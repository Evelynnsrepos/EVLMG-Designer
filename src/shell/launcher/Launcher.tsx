import { CircleHelp, FileArchive, FolderOpen, FolderPlus, GitBranch, Image, Maximize2, Minimize2, MoreHorizontal, Moon, Plus, Redo2, Search, Settings, Sun, Type, Undo2, Users } from 'lucide-react'
import { getVersion } from '@tauri-apps/api/app'
import { useCallback, useEffect, useRef, useState } from 'react'
import { saveBinaryFile, safeFileName } from '@/core/export'
import { getFs, isTauri } from '@/core/fs'
import { cloneProject, connectGitHub, listProjectRepos, repoNameFor, projectGitState, syncProjectFromGit, syncProjectToGit, useGitSync, type GitHubRepo, type ProjectGitState } from '@/core/gitsync'
import { assetUrl, pickAndImportAssets } from '@/core/assets'
import { newId, type RecentProject } from '@/core/model'
import { deleteProject, importProjectZip, isProjectFolder, loadProject, readRecents, removeRecent, saveMeta, upsertRecent, zipProject } from '@/core/project'
import { useAppStore, useProjectStore, useSettings, type HomeSection, type ProjectFolder, type SectionHeight, type SectionWidth } from '@/core/state'
import { confirmDialog, promptDialog } from '@/shared/dialogs'
import { Modal, PopMenu } from '@/shared/ui'
import { maybeStartTour, useHelp } from '../help/help'
import { toggleTheme, useTheme } from '../theme'
import { openSettings } from '../settings/open'
import { BackupsDialog } from './BackupsDialog'
import { UpdateCard } from '../updates/UpdateCard'
import { GpuCard } from '../updates/GpuCard'
import { homeLayout, moveSection, moveToFolder, WIDTH_COLUMNS } from './folders'
import { JoinDialog } from '../collab/CollabDialogs'
import { useLang } from '@/shared/i18n'
import { UI } from './launcherText'
import './launcher.css'

/** Drag type for a project card dragged onto a start-screen folder (0.21). */
const PROJECT_DRAG = 'application/x-egd-project'
/** Drag type for a section dragged by its title onto another section, to move it there. */
const SECTION_DRAG = 'application/x-egd-section'
/** How many cards the Recent projects section shows. */
const RECENT_COUNT = 12

/** Start screen layout changes are undoable (Ctrl+Z / Ctrl+Shift+Z) while the start screen is open. */
type Layout = { projectFolders: ProjectFolder[]; homeSections: HomeSection[] }
const past: Layout[] = []
const future: Layout[] = []
const snapshot = (): Layout => {
  const s = useSettings.getState()
  return { projectFolders: s.projectFolders, homeSections: s.homeSections }
}
function changeLayout(patch: Partial<Layout>) {
  past.push(snapshot())
  if (past.length > 100) past.shift()
  future.length = 0
  useSettings.getState().update(patch)
}
function undoLayout(redo = false) {
  const from = redo ? future : past
  const step = from.pop()
  if (!step) return
  ;(redo ? past : future).push(snapshot())
  useSettings.getState().update(step)
}
const setFolders = (projectFolders: ProjectFolder[]) => changeLayout({ projectFolders })
const setSections = (homeSections: HomeSection[]) => changeLayout({ homeSections })

async function newFolder(path?: string) {
  const name = (await promptDialog(UI.newSection, ''))?.trim()
  if (!name) return
  const id = newId()
  const folders = [...useSettings.getState().projectFolders, { id, name, open: true, paths: [] }]
  setFolders(path ? moveToFolder(folders, path, id) : folders)
}

/** Project list shown on startup (spec 4, PM-1..PM-8). */
export function Launcher() {
  useLang() // texts follow a language switch
  const [projects, setProjects] = useState<RecentProject[] | null>(null)
  const [missing, setMissing] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState('')
  // No window title bar on some Linux setups, so the start screen shows the version itself.
  useEffect(() => {
    if (isTauri()) getVersion().then(setVersion, () => {})
  }, [])
  const [joinOpen, setJoinOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  /** "Import from GitHub": the person's project repositories to pick from (0.20). */
  const [repos, setRepos] = useState<GitHubRepo[] | null>(null)
  const theme = useTheme()
  const folders = useSettings((s) => s.projectFolders)
  const sections = homeLayout(folders, useSettings((s) => s.homeSections))
  /** The section opened to fill the screen with its expand button, if any. */
  const [expanded, setExpanded] = useState<string | null>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')) return
      if (e.key === 'Escape') setExpanded(null)
      const mod = e.ctrlKey || e.metaKey
      if (!mod || !'zy'.includes(e.key.toLowerCase())) return
      e.preventDefault()
      undoLayout(e.shiftKey || e.key.toLowerCase() === 'y')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const refresh = useCallback(async () => {
    const list = await readRecents()
    const gone = new Set<string>()
    for (const p of list) if (!(await isProjectFolder(p.path))) gone.add(p.path)
    setMissing(gone)
    setProjects(list)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])
  useEffect(() => {
    maybeStartTour('launcher')
  }, [])

  const open = async (path: string) => {
    try {
      setError(null)
      await useProjectStore.getState().open(path)
      useAppStore.getState().go('editor')
    } catch (e) {
      setError(UI.couldNotOpen(e instanceof Error ? e.message : String(e)))
    }
  }

  const openExisting = async () => {
    const path = await getFs().pickFolder(UI.openFolder)
    if (!path) return
    if (!(await isProjectFolder(path))) {
      setError(UI.notProject)
      return
    }
    await open(path)
  }

  const openFromGit = async () => {
    // 0.21: Git on this computer is usually logged in to GitHub already, so connect first instead of asking for an address.
    if (!useSettings.getState().githubLogin) {
      setBusy(UI.connecting)
      const ok = await connectGitHub()
      setBusy(null)
      if (!ok) return cloneFrom((await promptDialog(UI.gitAddress, ''))?.trim())
    }
    try {
      setError(null)
      setBusy(UI.lookingUp)
      setRepos(await listProjectRepos())
    } catch (e) {
      setError(UI.couldNotList(e instanceof Error ? e.message : String(e)))
    } finally {
      setBusy(null)
    }
  }

  /** Put downloaded project folders on the start screen. */
  const addRecents = async (roots: string[]) => {
    for (const path of roots) {
      const { meta } = await loadProject(path)
      await upsertRecent({ path, name: meta.name, description: meta.description, image: meta.image ?? null, lastOpened: new Date().toISOString(), stats: { words: 0, images: 0 } })
    }
    await refresh()
  }

  const cloneFrom = async (url: string | undefined) => {
    setRepos(null)
    if (!url) return
    try {
      setError(null)
      setBusy(UI.downloading)
      const roots = await cloneProject(url)
      if (roots.length === 1) return void (await open(roots[0]))
      // A repository with several projects: put them all on the start screen.
      await addRecents(roots)
    } catch (e) {
      setError(UI.couldNotGit(e instanceof Error ? e.message : String(e)))
    } finally {
      setBusy(null)
    }
  }

  /** GitHub projects that are not on this computer yet (the start screen has no project with that repository name). */
  const onGitHubOnly = (list: GitHubRepo[]) => list.filter((r) => !projects?.some((p) => repoNameFor(p.name) === r.name))

  /** 0.21: download every GitHub project that is not here yet, onto the start screen. */
  const importAll = async (list: GitHubRepo[]) => {
    setRepos(null)
    const failed: string[] = []
    for (const [i, r] of list.entries()) {
      setBusy(UI.downloadingOne(r.name, i + 1, list.length))
      try {
        await addRecents(await cloneProject(r.cloneUrl))
      } catch (e) {
        failed.push(`${r.name}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    setBusy(null)
    setError(failed.length ? `${UI.failedSome(failed.length, list.length)}\n${failed.join('\n')}` : null)
  }

  const importZip = async () => {
    const [file] = await getFs().pickFiles(UI.importZip, ['zip'])
    if (!file) return
    try {
      setError(null)
      await open(await importProjectZip(await getFs().readBinary(file)))
    } catch (e) {
      setError(UI.couldNotImport((e as Error).message))
    }
  }

  // v0.20: the search box filters the cards by name and description.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = projects?.filter((p) => words.every((w) => `${p.name} ${p.description}`.toLowerCase().includes(w)))

  const card = (p: RecentProject) => (
    <ProjectCard key={p.path} project={p} missing={missing.has(p.path)} onOpen={() => void open(p.path)} onChanged={refresh} onError={setError} gitBusy={!!busy} />
  )

  return (
    // Right-click opens the app's own card and section menus; the browser's menu stays only where text is typed or selected.
    <div className="launcher" onContextMenu={(e) => !(e.target as Element).closest('input, textarea, [contenteditable]') && !getSelection()?.toString() && e.preventDefault()}>
      <header className="launcher-header">
        <div className="launcher-head-left">
          <div className="launcher-brand">
            <img src="/favicon.png" alt="" className="launcher-logo" />
            <h1>
              Eve.Lopment Games Designer {version && <span className="launcher-version muted">v{version}</span>}
            </h1>
          </div>
          {!!projects?.length && (
            <div className="launcher-tools">
              <button className="icon-btn launcher-add" title={UI.addSection} onClick={() => void newFolder()}>
                <FolderPlus size={17} />
              </button>
              <label className="launcher-search">
                <Search size={15} />
                <input className="input" type="search" placeholder={UI.search} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (e.preventDefault(), setQuery(''))} />
              </label>
              <button className="icon-btn" title={UI.undo} disabled={!past.length} onClick={() => undoLayout()}>
                <Undo2 size={16} />
              </button>
              <button className="icon-btn" title={UI.redo} disabled={!future.length} onClick={() => undoLayout(true)}>
                <Redo2 size={16} />
              </button>
            </div>
          )}
        </div>
        <div className="launcher-actions">
          <button className="icon-btn" title={UI.help} data-tour="help" onClick={() => useHelp.getState().openReport()}>
            <CircleHelp size={16} />
          </button>
          <button className="icon-btn" title={UI.settings} onClick={openSettings}>
            <Settings size={16} />
          </button>
          <button className="icon-btn" title={UI.theme} data-tour="theme-toggle" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button className="btn" data-tour="join-project" onClick={() => setJoinOpen(true)}>
            <Users size={16} /> {UI.join}
          </button>
          <button className="btn" data-tour="open-folder" onClick={() => void openExisting()}>
            <FolderOpen size={16} /> {UI.openExisting}
          </button>
          {isTauri() && (
            <button className="btn" title={UI.fromGitHint} onClick={() => void openFromGit()}>
              <GitBranch size={16} /> {UI.fromGit}
            </button>
          )}
          <button className="btn" onClick={() => void importZip()}>
            <FileArchive size={16} /> {UI.importZipBtn}
          </button>
          <button className="btn btn-primary" data-tour="new-project" onClick={() => useAppStore.getState().go('new-project')}>
            <Plus size={16} /> {UI.newProject}
          </button>
        </div>
      </header>

      <UpdateCard />
      <GpuCard />
      {error && <div className="launcher-error">{error}</div>}
      {busy && <div className="muted launcher-busy">{busy}</div>}
      {repos && (
        <Modal onClose={() => setRepos(null)}>
          <div className="gitsync-dialog">
            <h3>{UI.fromGitHub}</h3>
            {repos.length === 0 && <p className="muted">{UI.noRepos}</p>}
            <div className="gitsync-choices">
              {onGitHubOnly(repos).length > 1 && (
                <button className="btn btn-primary" onClick={() => void importAll(onGitHubOnly(repos))}>
                  {UI.importAll(onGitHubOnly(repos).length)}
                </button>
              )}
              {repos.map((r) => (
                <button key={r.name} className="btn" onClick={() => void cloneFrom(r.cloneUrl)}>
                  {r.name} <span className="muted gitsync-small">{onGitHubOnly([r]).length ? new Date(r.updatedAt).toLocaleDateString() : UI.alreadyHere}</span>
                </button>
              ))}
              <button className="btn btn-ghost" onClick={() => void promptDialog(UI.gitAddress, '').then((u) => cloneFrom(u?.trim()))}>
                {UI.otherAddress}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {joinOpen && (
        <JoinDialog
          onClose={() => setJoinOpen(false)}
          onJoined={(root) => {
            setJoinOpen(false)
            void open(root)
          }}
        />
      )}

      {projects && projects.length === 0 && (
        <div className="launcher-empty">
          <h2>{UI.noProjects}</h2>
          <p className="muted">{UI.firstProject}</p>
          <button className="btn btn-primary" onClick={() => useAppStore.getState().go('new-project')}>
            <Plus size={16} /> {UI.newProject}
          </button>
        </div>
      )}

      {!!projects?.length && shown?.length === 0 && <p className="muted">{UI.noMatch(query)}</p>}

      {words.length ? (
        <div className="project-grid">{shown?.map(card)}</div>
      ) : (
        !!projects?.length && (
          <div className={`home-grid${expanded ? ' expanded' : ''}`}>
            {sections
              .filter((sec) => !expanded || sec.id === expanded)
              .map((sec) => {
                const folder = folders.find((f) => f.id === sec.id)
                const list =
                  sec.id === 'recent' ? projects.slice(0, RECENT_COUNT) : sec.id === 'rest' ? projects.filter((p) => !folders.some((f) => f.paths.includes(p.path))) : projects.filter((p) => folder!.paths.includes(p.path))
                // With no sections of your own, "All projects" would only repeat what Recent already shows.
                if (sec.id === 'rest' && (!list.length || (!folders.length && projects.length <= RECENT_COUNT))) return null
                const title = folder?.name ?? (sec.id === 'recent' ? UI.recent : folders.length ? UI.notInSection : UI.all)
                return (
                  <FolderSection key={sec.id} section={sec} sections={sections} title={title} folder={folder} folders={folders} expanded={expanded === sec.id} onExpand={(on) => setExpanded(on ? sec.id : null)}>
                    {list.map(card)}
                  </FolderSection>
                )
              })}
          </div>
        )
      )}
    </div>
  )
}

const WIDTHS: SectionWidth[] = ['narrow', 'medium', 'wide', 'half', 'full']
const HEIGHTS: SectionHeight[] = ['short', 'tall']

/**
 * A start screen section: a box with a light edge. A folder section ("Games", "YouTube videos") holds the projects put
 * into it; Recent projects and "Not in a section" are built in. Every section can be resized and moved, and opened to
 * fill the screen with the expand button in its corner. Two short sections next to a tall one stack on top of each other.
 */
function FolderSection({
  section,
  sections,
  title,
  folder,
  folders,
  expanded,
  onExpand,
  children,
}: {
  section: HomeSection
  sections: HomeSection[]
  title: string
  folder?: ProjectFolder
  folders: ProjectFolder[]
  expanded: boolean
  onExpand: (on: boolean) => void
  children: React.ReactNode[]
}) {
  useLang() // texts follow a language switch
  const [over, setOver] = useState<'project' | 'section' | null>(null)
  const [menu, setMenu] = useState(false)
  const menuBtn = useRef<HTMLButtonElement>(null)
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null)
  const at = sections.findIndex((s) => s.id === section.id)
  const resize = (patch: Partial<HomeSection>) => setSections(sections.map((s) => (s.id === section.id ? { ...s, ...patch } : s)))
  const move = (by: number) => {
    setMenu(false)
    setSections(moveSection(sections, section.id, by < 0 ? sections[at - 1].id : (sections[at + 2]?.id ?? null)))
  }
  const rename = async () => {
    setMenu(false)
    const name = (await promptDialog(UI.renameSection, folder!.name))?.trim()
    if (name) setFolders(folders.map((f) => (f.id === folder!.id ? { ...f, name } : f)))
  }
  const remove = async () => {
    setMenu(false)
    const ok = await confirmDialog({ title: UI.deleteSectionQ(folder!.name), message: UI.deleteSectionMsg, confirmLabel: UI.deleteSection })
    if (ok) setFolders(folders.filter((f) => f.id !== folder!.id))
  }
  return (
    <section
      className={`home-section${over ? ` drop-${over}` : ''}${expanded ? ' expanded' : ''}`}
      style={{ '--w': WIDTH_COLUMNS[section.width], '--h': section.height === 'tall' ? 2 : 1 } as React.CSSProperties}
      onDragOver={(e) => {
        const kind = e.dataTransfer.types.includes(SECTION_DRAG) ? 'section' : e.dataTransfer.types.includes(PROJECT_DRAG) && section.id !== 'recent' ? 'project' : null
        if (!kind) return
        e.preventDefault()
        setOver(kind)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null)}
      onContextMenu={(e) => {
        e.preventDefault()
        setPoint({ x: e.clientX, y: e.clientY })
        setMenu(true)
      }}
      onDrop={(e) => {
        setOver(null)
        const moved = e.dataTransfer.getData(SECTION_DRAG)
        if (moved) return setSections(moveSection(sections, moved, section.id))
        const path = e.dataTransfer.getData(PROJECT_DRAG)
        if (path && section.id !== 'recent') setFolders(moveToFolder(folders, path, folder?.id ?? null))
      }}
    >
      <h2 className="home-section-title" draggable={!expanded} title={UI.dragSection} onDragStart={(e) => e.dataTransfer.setData(SECTION_DRAG, section.id)}>
        <span className="home-section-name">{title}</span>
        <span className="muted launcher-section-count">{children.length}</span>
        <button ref={menuBtn} className="icon-btn home-section-menu-btn" title={folder ? UI.sectionMenu : UI.sectionMenuBuiltIn} onClick={() => (setPoint(null), setMenu(!menu))}>
          <MoreHorizontal size={16} />
        </button>
        {menu && (
          <PopMenu anchor={point ?? menuBtn.current} className="home-section-menu" onClose={() => setMenu(false)}>
            <div className="home-size-label muted">{UI.width}</div>
            <div className="home-size-row">
              {WIDTHS.map((w) => (
                <button key={w} className={`template-chip${section.width === w ? ' on' : ''}`} onClick={() => resize({ width: w })}>
                  {UI.widths[w]}
                </button>
              ))}
            </div>
            <div className="home-size-label muted">{UI.height}</div>
            <div className="home-size-row">
              {HEIGHTS.map((h) => (
                <button key={h} className={`template-chip${section.height === h ? ' on' : ''}`} onClick={() => resize({ height: h })}>
                  {UI.heights[h]}
                </button>
              ))}
            </div>
            <button disabled={at === 0} onClick={() => move(-1)}>
              {UI.moveEarlier}
            </button>
            <button disabled={at === sections.length - 1} onClick={() => move(1)}>
              {UI.moveLater}
            </button>
            {folder && <button onClick={() => void rename()}>{UI.rename}</button>}
            {folder && (
              <button className="danger" onClick={() => void remove()}>
                {UI.deleteSection}
              </button>
            )}
          </PopMenu>
        )}
      </h2>
      <div className="home-section-body">
        {children.length ? <div className="project-grid">{children}</div> : <p className="muted launcher-section-empty">{section.id === 'recent' ? UI.emptyRecent : UI.emptySection}</p>}
      </div>
      <button className="icon-btn home-expand" title={expanded ? UI.backToAll : UI.expand} onClick={() => onExpand(!expanded)}>
        {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
      </button>
    </section>
  )
}

function ProjectCard({
  project,
  missing,
  onOpen,
  onChanged,
  onError,
  gitBusy,
}: {
  project: RecentProject
  missing: boolean
  onOpen: () => void
  onChanged: () => void
  onError: (message: string) => void
  gitBusy: boolean
}) {
  useLang() // texts follow a language switch
  const [menu, setMenu] = useState(false)
  const menuBtn = useRef<HTMLButtonElement>(null)
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null)
  // 0.20: whether the project is saved to Git, shown as a marker on the card.
  const [git, setGit] = useState<ProjectGitState | null>(null)
  const gitRunning = !!useGitSync((s) => s.busy) || gitBusy
  useEffect(() => {
    let live = true
    if (isTauri() && !missing && !gitRunning) void projectGitState(project.path).then((g) => live && setGit(g), () => {})
    return () => {
      live = false
    }
  }, [project.path, missing, gitRunning])
  const gitAction = async (job: () => Promise<boolean>) => {
    setMenu(false)
    if (!(await job())) onError(useGitSync.getState().error ?? UI.gitFailed)
    onChanged()
  }
  const [showBackups, setShowBackups] = useState(false)
  const folders = useSettings((s) => s.projectFolders)
  const inFolder = folders.find((f) => f.paths.includes(project.path))

  const editMeta = async (field: 'name' | 'description') => {
    const value = await promptDialog(field === 'name' ? UI.renameProject : UI.editDescription, project[field])
    if (value === null || (field === 'name' && !value.trim())) return
    const loaded = await loadProject(project.path)
    const meta = { ...loaded.meta, [field]: value.trim() }
    await saveMeta(project.path, meta)
    await upsertRecent({ ...project, name: meta.name, description: meta.description })
    onChanged()
  }

  /** v0.13: an optional picture on the project's card. */
  const setImage = async (pick: boolean) => {
    setMenu(false)
    const [asset] = pick ? await pickAndImportAssets(project.path, 'image', UI.picture) : []
    if (pick && !asset) return
    const loaded = await loadProject(project.path)
    await saveMeta(project.path, { ...loaded.meta, image: asset?.path ?? null })
    await upsertRecent({ ...project, image: asset?.path ?? null })
    onChanged()
  }
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    if (project.image) void assetUrl(project.path, project.image).then((u) => live && setImageUrl(u))
    return () => {
      live = false
    }
  }, [project.path, project.image])

  const exportZip = async () => {
    setMenu(false)
    try {
      const bytes = await zipProject(project.path)
      await saveBinaryFile({ title: UI.exportProject, defaultName: `${safeFileName(project.name)}.zip`, bytes, filter: { name: 'Zip', extensions: ['zip'] } })
    } catch (e) {
      onError(UI.couldNotExport((e as Error).message))
    }
  }

  const remove = async () => {
    const ok = await confirmDialog({
      title: UI.deleteProjectQ(project.name),
      message: UI.deleteProjectMsg(project.path),
      confirmLabel: UI.deleteProject,
      danger: true,
    })
    if (!ok) return
    await deleteProject(project.path)
    await removeRecent(project.path)
    onChanged()
  }

  return (
    <div className={`project-card${missing ? ' missing' : ''}`} draggable
      onDragStart={(e) => e.dataTransfer.setData(PROJECT_DRAG, project.path)}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation() // not the section's menu too
        setPoint({ x: e.clientX, y: e.clientY })
        setMenu(true)
      }}
    >
      <button className="project-card-main" onClick={onOpen} disabled={missing}>
        {project.image && imageUrl && <img className="project-card-image" src={imageUrl} alt="" />}
        <h3>
          {git && (
            <span className={`project-git project-git-${git.state}`} title={git.detail} aria-label={git.detail}>
              <GitBranch size={13} />
              {git.state === 'public' && <span className="project-git-badge">{UI.public}</span>}
            </span>
          )}
          {project.name}
        </h3>
        {project.description && <p className="muted">{project.description}</p>}
        <div className="project-stats">
          {missing ? (
            <span>{UI.folderMissing}</span>
          ) : (
            <>
              <span title={UI.words}>
                <Type size={13} /> {UI.wordCount(project.stats.words.toLocaleString())}
              </span>
              <span title={UI.images}>
                <Image size={13} /> {UI.imageCount(project.stats.images.toLocaleString())}
              </span>
            </>
          )}
        </div>
      </button>
      <button ref={menuBtn} className="icon-btn project-card-menu" title={UI.projectMenu} onClick={() => (setPoint(null), setMenu(!menu))}>
        <MoreHorizontal size={16} />
      </button>
      {menu && (
        <PopMenu anchor={point ?? menuBtn.current} onClose={() => setMenu(false)}>
          {missing ? (
            <button
              onClick={async () => {
                await removeRecent(project.path)
                onChanged()
              }}
            >
              {UI.removeFromList}
            </button>
          ) : (
            <>
              <button onClick={() => void editMeta('name')}>{UI.rename}</button>
              <button onClick={() => void editMeta('description')}>{UI.editDescription}</button>
              <button onClick={() => void setImage(true)}>{project.image ? UI.changePicture : UI.addPicture}</button>
              {project.image && <button onClick={() => void setImage(false)}>{UI.removePicture}</button>}
              {folders
                .filter((f) => f.id !== inFolder?.id)
                .map((f) => (
                  <button key={f.id} onClick={() => (setMenu(false), setFolders(moveToFolder(folders, project.path, f.id)))}>
                    {UI.moveTo(f.name)}
                  </button>
                ))}
              {inFolder && <button onClick={() => (setMenu(false), setFolders(moveToFolder(folders, project.path, null)))}>{UI.takeOutOf(inFolder.name)}</button>}
              <button onClick={() => (setMenu(false), void newFolder(project.path))}>{UI.moveToNew}</button>
              <button onClick={() => void getFs().revealInFolder(project.path)}>{UI.showInFolder}</button>
              <button onClick={() => void exportZip()}>{UI.exportZip}</button>
              {isTauri() && (
                <button disabled={gitRunning} onClick={() => void gitAction(() => syncProjectToGit(project.path, project.name))}>
                  {UI.syncTo}
                </button>
              )}
              {git && git.state !== 'off' && (
                <button disabled={gitRunning} onClick={() => void gitAction(() => syncProjectFromGit(project.path))}>
                  {UI.syncFrom}
                </button>
              )}
              <button
                onClick={() => {
                  setMenu(false)
                  setShowBackups(true)
                }}
              >
                {UI.restoreBackup}
              </button>
              <button className="danger" onClick={() => void remove()}>
                {UI.delete}
              </button>
            </>
          )}
        </PopMenu>
      )}
      {showBackups && <BackupsDialog project={project} onClose={() => setShowBackups(false)} onRestored={onChanged} />}
    </div>
  )
}
