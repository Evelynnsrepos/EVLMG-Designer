import { ArchiveRestore, ArrowLeft, ArrowRight, BookOpen, FolderClosed, FolderOpen, Search, Star, Boxes, ChevronDown, ChevronRight, CircleHelp, House, LayoutDashboard, Moon, Network, PanelLeftClose, PanelLeftOpen, Palette, Plus, Gem, Settings, Sun, Trash2, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { newId, type ComponentType, type Id, type SidebarFolder } from '@/core/model'
import { allManifests, getManifest, type ComponentManifest } from '@/core/registry'
import { copyDocument, flushDocument, useAppStore, useProjectStore, useSettings } from '@/core/state'
import { shownTool } from './optionalTools'
import { confirmDialog, promptDialog } from '@/shared/dialogs'
import { backToProjects, closePanel, DRAG_MIME, newDocument, openComponent, replaceWithComponent, type DragPayload } from './actions'
import { leaves } from '../workspace/layoutTree'
import { startToolDrag } from '../workspace/toolDrag'
import { useHelp } from '../help/help'
import { openSettings } from '../settings/open'
import { openDesignBook } from '../designBook/open'
import { useEngineExport } from '../engineExport/open'
import { openRarities } from '@/shared/categories'
import { jumpBack, jumpForward, useJumpHistory } from '@/shared/entityList/navigation'
import { usePlugins } from '../plugins/plugins'
import { ProjectThemeDialog } from './projectTheme'
import { PresenceDots, ShareDialog, TeammateDots } from '../collab/CollabDialogs'
import { GitSyncRow } from '../gitsync/GitSync'
import { ProjectBackupsDialog } from '../launcher/BackupsDialog'
import { useSidebarAsk } from './sidebarAsk'
import { CloseToolDialog, RestoreToolDialog, type CloseChoice, type RestoreChoice } from './ToolDialogs'
import { BACKGROUND_TOOLS, deleteToolContent, hideTool, toolHasContent } from './toolContent'
import { defaultKeys, formatCombo } from '@/core/shortcuts'
import { keyHint } from '@/shared/hotkeyHints'
import { openToolMap } from '../toolMap/open'
import { toggleTheme, useTheme } from '../theme'
import { MOVED_TOOLS, TOOL_GROUPS, toolGroup } from './toolGroups'
import { groupName, toolUseWhen, UI } from './sidebarText'
import { useLang } from '@/shared/i18n'

/** Colours for tools and folders in the sidebar (v0.13); null = none. */
const TOOL_COLORS: (string | null)[] = [null, '#e03131', '#f08c00', '#f5b301', '#2f9e44', '#0c8599', '#1971c2', '#7048e8', '#c2255c']

/** A right-click menu at the pointer that opens upward in the lower half of the window, so it is never cut off (v0.13). */
const menuAt = (x: number, y: number): React.CSSProperties =>
  y > window.innerHeight / 2
    ? { position: 'fixed', left: x, bottom: window.innerHeight - y, maxHeight: y - 8, overflowY: 'auto' }
    : { position: 'fixed', left: x, top: y, maxHeight: window.innerHeight - y - 8, overflowY: 'auto' }

/** Always-visible component sidebar (SB-1..SB-7). */
export function Sidebar() {
  useLang() // texts follow a language switch
  const meta = useProjectStore((s) => s.meta)
  const updateMeta = useProjectStore((s) => s.updateMeta)
  const layoutMode = useAppStore((s) => s.layoutMode)
  const theme = useTheme()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [addOpen, setAddOpen] = useState<React.CSSProperties | null>(null)
  const [themeOpen, setThemeOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [backupsOpen, setBackupsOpen] = useState(false)
  const ask = useSidebarAsk((s) => s.ask)
  const [search, setSearch] = useState('')
  const [dropOn, setDropOn] = useState<string | null>(null)
  const [folderMenu, setFolderMenu] = useState<{ id: Id; x: number; y: number } | null>(null)
  const [docMenu, setDocMenu] = useState<{ id: Id; type: ComponentType; title: string; x: number; y: number } | null>(null)
  const [moreOpen, setMoreOpen] = useState(() => {
    try {
      // Fewer buttons by default (her ask, 0.32): Show more opens the rest.
      return localStorage.getItem('egd.sidebar.more') === '1'
    } catch {
      return false
    }
  })
  const toggleMore = () => {
    setMoreOpen(!moreOpen)
    try {
      localStorage.setItem('egd.sidebar.more', moreOpen ? '0' : '1')
    } catch {
      // only a convenience
    }
  }
  const [toolMenu, setToolMenu] = useState<{ manifest: ComponentManifest; x: number; y: number } | null>(null)
  const [closing, setClosing] = useState<ComponentManifest | null>(null)
  const [restoring, setRestoring] = useState<ComponentManifest | null>(null)
  usePlugins((s) => s.installed) // re-render when plugin tools come and go
  const askProject = useSettings((s) => s.askProject)
  const mapKey = useSettings((s) => s.shortcuts['app.map'])?.[0] ?? defaultKeys('app.map')[0]
  /** The Add tool menu opens below the button, or above it when there is more room there. */
  const openAddAt = (button: HTMLElement) => {
    const r = button.getBoundingClientRect()
    const below = window.innerHeight - r.bottom
    setAddOpen(below >= r.top || below > 480 ? { left: r.left + 4, top: r.bottom, maxHeight: below - 8 } : { left: r.left + 4, bottom: window.innerHeight - r.top, maxHeight: r.top - 8 })
  }
  // Ctrl+K asks for one of the sidebar's menus or dialogs (Git sync answers in its own row).
  useEffect(() => {
    if (!ask || ask === 'git') return
    useSidebarAsk.setState({ ask: null })
    if (ask === 'share') setShareOpen(true)
    else if (ask === 'look') setThemeOpen(true)
    else if (ask === 'backups') setBackupsOpen(true)
    else {
      const button = document.querySelector<HTMLElement>('[data-tour="add-component"]')
      if (button) openAddAt(button)
    }
  }, [ask])
  if (!meta) return null
  const collapsed = meta.sidebarCollapsed
  const favorites = meta.favorites ?? []
  // v0.13: starred tools first, then the rest in the order the user dragged them into.
  const order = [...favorites.filter((t) => meta.enabledComponents.includes(t)), ...meta.enabledComponents.filter((t) => !favorites.includes(t))]
  const q = search.trim().toLowerCase()
  const enabled = order
    .map(getManifest)
    .filter((m): m is ComponentManifest => !!m && shownTool(m.type, askProject))
    .filter((m) => !q || m.name.toLowerCase().includes(q) || meta.documents.some((d) => d.type === m.type && d.title.toLowerCase().includes(q)))
  const toggleFavorite = (type: ComponentType) => updateMeta({ favorites: favorites.includes(type) ? favorites.filter((t) => t !== type) : [...favorites, type] })
  // v0.13: colours and folders.
  const toolColors = meta.toolColors ?? {}
  const folders = meta.folders ?? []
  const setFolders = (next: SidebarFolder[]) => updateMeta({ folders: next })
  const folderOf = (t: ComponentType) => folders.find((f) => f.tools.includes(t))
  const shown = new Set(enabled.map((m) => m.type))
  const topTools = enabled.filter((m) => favorites.includes(m.type))
  const shownFolders = folders
    .map((folder) => ({ folder, tools: folder.tools.filter((t) => shown.has(t) && !favorites.includes(t)).map(getManifest).filter((m): m is ComponentManifest => !!m) }))
    .filter((x) => !q || x.tools.length || x.folder.name.toLowerCase().includes(q))
  const restTools = enabled.filter((m) => !favorites.includes(m.type) && !folderOf(m.type))
  const intoFolder = (t: ComponentType, folderId: Id | null) =>
    updateMeta({ folders: folders.map((f) => ({ ...f, tools: f.id === folderId ? [...f.tools.filter((x) => x !== t), t] : f.tools.filter((x) => x !== t) })), favorites: favorites.filter((x) => x !== t) })
  const newFolder = async (withTool?: ComponentType) => {
    const name = await promptDialog(UI.newFolder, UI.folder)
    if (!name?.trim()) return
    const f: SidebarFolder = { id: newId(), name: name.trim(), tools: withTool ? [withTool] : [] }
    updateMeta({ folders: [...folders.map((x) => ({ ...x, tools: x.tools.filter((t) => t !== withTool) })), f], favorites: withTool ? favorites.filter((x) => x !== withTool) : favorites })
  }
  const deleteDocument = async (id: Id, title: string) => {
    const ok = await confirmDialog({ title: UI.deleteDocQ, message: UI.deleteDocMsg(title), confirmLabel: UI.delete, danger: true })
    if (!ok) return
    const open = leaves(useProjectStore.getState().meta?.layout ?? null).find((p) => p.documentId === id)
    if (open) await closePanel(open.id)
    await useProjectStore.getState().removeDocument(id)
  }

  /** Drop tool `from` onto tool `to`: it moves there, and joins `to`'s folder or stars like `to`. */
  const moveTool = (from: ComponentType, to: ComponentType) => {
    if (from === to) return
    const without = (list: ComponentType[]) => list.filter((t) => t !== from)
    const insert = (list: ComponentType[]) => {
      const i = list.indexOf(to)
      return i < 0 ? [...list, from] : [...list.slice(0, i), from, ...list.slice(i)]
    }
    const target = favorites.includes(to) ? null : folderOf(to)
    updateMeta({
      enabledComponents: insert(without(meta.enabledComponents)),
      favorites: favorites.includes(to) ? insert(without(favorites)) : without(favorites),
      folders: folders.map((f) => ({ ...f, tools: f.id === target?.id ? insert(without(f.tools)) : without(f.tools) })),
    })
  }
  const available = allManifests().filter((m) => !meta.enabledComponents.includes(m.type) && shownTool(m.type, askProject))

  const openAdd = (e: React.MouseEvent<HTMLButtonElement>) => openAddAt(e.currentTarget)
  const addTool = async (m: ComponentManifest) => {
    setAddOpen(null)
    if (!BACKGROUND_TOOLS.includes(m.type) && (await toolHasContent(m.type))) setRestoring(m)
    else {
      useProjectStore.getState().enableComponent(m.type)
      openComponent(m.type)
    }
  }
  const finishRestore = async (choice: RestoreChoice) => {
    const m = restoring
    setRestoring(null)
    if (!m || !choice) return
    if (choice === 'delete') await deleteToolContent(m.type)
    useProjectStore.getState().enableComponent(m.type)
    openComponent(m.type)
  }
  const closeTool = async (m: ComponentManifest) => {
    setToolMenu(null)
    if (await toolHasContent(m.type)) setClosing(m)
    else await hideTool(m.type)
  }
  const finishClose = async (choice: CloseChoice) => {
    const m = closing
    setClosing(null)
    if (!m || !choice) return
    await hideTool(m.type)
    if (choice === 'delete') await deleteToolContent(m.type)
  }

  const dragProps = (type: ComponentType, documentId: Id | null) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      const payload: DragPayload = { type, documentId }
      e.dataTransfer.setData(DRAG_MIME, JSON.stringify(payload))
      e.dataTransfer.effectAllowed = 'copy'
    },
    onDragEnd: () => setDropOn(null),
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => startToolDrag(e, { type, documentId }),
  })

  const renderTool = (m: ComponentManifest) => {
          const docs = meta.documents.filter((d) => d.type === m.type && (!q || m.name.toLowerCase().includes(q) || d.title.toLowerCase().includes(q)))
          const isOpen = q ? true : (expanded[m.type] ?? true)
          const fav = favorites.includes(m.type)
          return (
            <div key={m.type}>
              <div
                className={`sidebar-item${dropOn === m.type ? ' drop-target' : ''}`}
                style={toolColors[m.type] ? ({ ['--tool-color' as string]: toolColors[m.type] } as React.CSSProperties) : undefined}
                data-colored={toolColors[m.type] ? '' : undefined}
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes(DRAG_MIME)) return
                  e.preventDefault()
                  setDropOn(m.type)
                }}
                onDragLeave={() => setDropOn(null)}
                onDrop={(e) => {
                  setDropOn(null)
                  const raw = e.dataTransfer.getData(DRAG_MIME)
                  if (!raw) return
                  e.preventDefault()
                  moveTool((JSON.parse(raw) as DragPayload).type, m.type)
                }}
              >
                <button
                  className="sidebar-row"
                  title={UI.openTool(m.name)}
                  onClick={(e) => (e.shiftKey ? openComponent(m.type) : void replaceWithComponent(m.type))}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setToolMenu({ manifest: m, x: e.clientX, y: e.clientY })
                  }}
                  {...dragProps(m.type, m.multiDocument ? (docs[0]?.id ?? null) : null)}
                >
                  <m.icon size={16} />
                  {!collapsed && <span>{m.name}</span>}
                  {!collapsed && <TeammateDots at={m.type} wholeType={m.multiDocument && !isOpen} />}
                </button>
                {!collapsed && (
                  <button className={`icon-btn sidebar-star${fav ? ' on' : ''}`} title={fav ? UI.unstarHint : UI.starHint} aria-label={fav ? UI.unstar(m.name) : UI.star(m.name)} aria-pressed={fav} onClick={() => toggleFavorite(m.type)}>
                    <Star size={13} fill={fav ? 'currentColor' : 'none'} />
                  </button>
                )}
                {!collapsed && m.multiDocument && (
                  <button className="icon-btn" title={isOpen ? UI.collapse : UI.expand} onClick={() => setExpanded({ ...expanded, [m.type]: !isOpen })}>
                    {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </button>
                )}
              </div>
              {!collapsed && m.multiDocument && isOpen && (
                <div className="sidebar-docs">
                  {docs.map((d) => (
                    <div key={d.id} className="sidebar-item">
                      <button
                        className="sidebar-row sidebar-doc"
                        onClick={(e) => (e.shiftKey ? openComponent(m.type, d.id) : void replaceWithComponent(m.type, d.id))}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          setDocMenu({ id: d.id, type: m.type, title: d.title, x: e.clientX, y: e.clientY })
                        }}
                        title={UI.docHint(d.title)}
                        {...dragProps(m.type, d.id)}
                      >
                        <span>{d.title}</span>
                        <TeammateDots at={`${m.type}/${d.id}`} />
                      </button>
                      <button
                        className="icon-btn sidebar-doc-delete"
                        title={UI.deleteDoc}
                        onClick={() => void deleteDocument(d.id, d.title)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                  <button className="sidebar-row sidebar-doc sidebar-new" title={UI.newHint} onClick={(e) => newDocument(m.type, !e.shiftKey)}>
                    <Plus size={13} /> <span>{UI.new}</span>
                  </button>
                </div>
              )}
            </div>
          )
  }

  return (
    <nav className={`sidebar${collapsed ? ' collapsed' : ''}`} aria-label={UI.tools}>
      <div className="sidebar-top">
        <div className="sidebar-top-split">
          <button className="sidebar-row" onClick={() => void backToProjects()} title={UI.backToProjects}>
            <House size={16} />
            {!collapsed && <span>{UI.projects}</span>}
          </button>
          {/* Arrange mode without a keyboard (same as Esc): tablets, and anyone who prefers a button. */}
          <button
            className={`sidebar-row sidebar-arrange${layoutMode ? ' on' : ''}`}
            data-tour="arrange"
            onClick={() => useAppStore.getState().setLayoutMode(!layoutMode)}
            title={layoutMode ? UI.doneArrangingHint : UI.arrangeHint}
            aria-label={layoutMode ? UI.doneArranging : UI.arrange}
            aria-pressed={layoutMode}
          >
            <LayoutDashboard size={16} />
          </button>
          <button className="sidebar-row sidebar-arrange" onClick={openToolMap} title={UI.toolMapHint(mapKey ? formatCombo(mapKey) : '')} aria-label={UI.toolMap} {...keyHint(mapKey)}>
            <Network size={16} />
          </button>
          {/* Light / dark without going back to the start screen. */}
          <button className="sidebar-row sidebar-arrange" onClick={toggleTheme} title={UI.theme} aria-label={UI.theme}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
        {!collapsed && <div className="sidebar-project" title={meta.name}>{meta.name}</div>}
        <JumpButtons />
      </div>

      {!collapsed && (
        <label className="sidebar-search">
          <Search size={14} />
          <input
            className="input"
            placeholder={UI.search}
            aria-label={UI.search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (e.preventDefault(), setSearch(''))}
          />
        </label>
      )}
      <div className="sidebar-list" data-tour="sidebar-list">
        {q && enabled.length === 0 && <div className="sidebar-menu-note">{UI.nothing}</div>}
        {topTools.map(renderTool)}
        {shownFolders.map(({ folder: f, tools }) => (
          <div key={f.id} className="sidebar-folder" style={f.color ? ({ ['--tool-color' as string]: f.color } as React.CSSProperties) : undefined}>
            <div
              className={`sidebar-item sidebar-folder-head${dropOn === f.id ? ' drop-target' : ''}`}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(DRAG_MIME)) return
                e.preventDefault()
                setDropOn(f.id)
              }}
              onDragLeave={() => setDropOn(null)}
              onDrop={(e) => {
                setDropOn(null)
                const raw = e.dataTransfer.getData(DRAG_MIME)
                if (!raw) return
                e.preventDefault()
                intoFolder((JSON.parse(raw) as DragPayload).type, f.id)
              }}
            >
              <button
                className="sidebar-row"
                title={UI.folderHint(f.name)}
                onClick={() => setFolders(folders.map((x) => (x.id === f.id ? { ...x, collapsed: !x.collapsed } : x)))}
                onContextMenu={(e) => {
                  e.preventDefault()
                  setFolderMenu({ id: f.id, x: e.clientX, y: e.clientY })
                }}
              >
                {f.collapsed && !q ? <FolderClosed size={16} /> : <FolderOpen size={16} />}
                {!collapsed && <span>{f.name}</span>}
              </button>
            </div>
            {(!f.collapsed || q) && <div className="sidebar-folder-tools">{tools.map(renderTool)}</div>}
          </div>
        ))}
        {restTools.map(renderTool)}
        <button className="sidebar-row" title={UI.addTool} data-tour="add-component" onClick={openAdd}>
          <Plus size={16} />
          {!collapsed && <span>{UI.addTool}</span>}
        </button>
        {addOpen && (
          <div className="menu-backdrop" onMouseDown={() => setAddOpen(null)}>
            <AddToolMenu style={addOpen} available={available} onAdd={(m) => void addTool(m)} onClose={() => setAddOpen(null)} />
          </div>
        )}
      </div>

      <div className="sidebar-bottom">
        <button className="sidebar-row" title={moreOpen ? UI.fewer : UI.allButtons} aria-expanded={moreOpen} data-tour="more" onClick={toggleMore}>
          {moreOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          {!collapsed && <span>{moreOpen ? UI.showLess : UI.showMore}</span>}
        </button>
        {toolMenu && (
          <div className="menu-backdrop" onMouseDown={() => setToolMenu(null)} onContextMenu={(e) => e.preventDefault()}>
            <div className="menu" style={menuAt(toolMenu.x, toolMenu.y)} onMouseDown={(e) => e.stopPropagation()}>
              <div className="sidebar-menu-label">{UI.colour}</div>
              <div className="sidebar-swatches" aria-label={UI.colour}>
                {TOOL_COLORS.map((c) => (
                  <button
                    key={c ?? 'none'}
                    className={`sidebar-swatch${(toolColors[toolMenu.manifest.type] ?? null) === c ? ' on' : ''}`}
                    style={{ background: c ?? 'transparent' }}
                    title={c ? UI.colour : UI.noColour}
                    aria-label={c ? UI.colourOf(c) : UI.noColour}
                    onClick={() => {
                      const next = { ...toolColors }
                      if (c) next[toolMenu.manifest.type] = c
                      else delete next[toolMenu.manifest.type]
                      updateMeta({ toolColors: next })
                      setToolMenu(null)
                    }}
                  />
                ))}
              </div>
              {folders
                .filter((f) => !f.tools.includes(toolMenu.manifest.type))
                .map((f) => (
                  <button key={f.id} onClick={() => (intoFolder(toolMenu.manifest.type, f.id), setToolMenu(null))}>
                    {UI.putIn(f.name)}
                  </button>
                ))}
              {folderOf(toolMenu.manifest.type) && <button onClick={() => (intoFolder(toolMenu.manifest.type, null), setToolMenu(null))}>{UI.takeOut}</button>}
              <button onClick={() => (void newFolder(toolMenu.manifest.type), setToolMenu(null))}>{UI.putInNew}</button>
              <button className="danger" onClick={() => void closeTool(toolMenu.manifest)}>
                {UI.closeTool}
              </button>
            </div>
          </div>
        )}
        {docMenu && (
          <div className="menu-backdrop" onMouseDown={() => setDocMenu(null)} onContextMenu={(e) => e.preventDefault()}>
            <div className="menu" style={menuAt(docMenu.x, docMenu.y)} onMouseDown={(e) => e.stopPropagation()}>
              <button
                onClick={async () => {
                  const d = docMenu
                  setDocMenu(null)
                  const title = await promptDialog(UI.rename, d.title)
                  if (title?.trim()) useProjectStore.getState().renameDocument(d.id, title.trim())
                }}
              >
                {UI.rename}
              </button>
              <button
                onClick={async () => {
                  const d = docMenu
                  setDocMenu(null)
                  await flushDocument(d.type, d.id)
                  const copy = useProjectStore.getState().addDocument(d.type, UI.copyOf(d.title))
                  await copyDocument(d.type, d.id, copy.id)
                  void replaceWithComponent(d.type, copy.id)
                }}
              >
                {UI.duplicate}
              </button>
              <button
                className="danger"
                onClick={() => {
                  const d = docMenu
                  setDocMenu(null)
                  void deleteDocument(d.id, d.title)
                }}
              >
                {UI.delete}
              </button>
            </div>
          </div>
        )}
        {folderMenu && (
          <div className="menu-backdrop" onMouseDown={() => setFolderMenu(null)} onContextMenu={(e) => e.preventDefault()}>
            <div className="menu" style={menuAt(folderMenu.x, folderMenu.y)} onMouseDown={(e) => e.stopPropagation()}>
              <div className="sidebar-swatches" aria-label={UI.folderColour}>
                {TOOL_COLORS.map((c) => (
                  <button
                    key={c ?? 'none'}
                    className="sidebar-swatch"
                    style={{ background: c ?? 'transparent' }}
                    aria-label={c ? UI.colourOf(c) : UI.noColour}
                    onClick={() => (setFolders(folders.map((f) => (f.id === folderMenu.id ? { ...f, color: c } : f))), setFolderMenu(null))}
                  />
                ))}
              </div>
              <button
                onClick={async () => {
                  const f = folders.find((x) => x.id === folderMenu.id)
                  setFolderMenu(null)
                  const name = f && (await promptDialog(UI.renameFolder, f.name))
                  if (f && name?.trim()) setFolders(folders.map((x) => (x.id === f.id ? { ...x, name: name.trim() } : x)))
                }}
              >
                {UI.rename}
              </button>
              <button className="danger" onClick={() => (setFolders(folders.filter((f) => f.id !== folderMenu.id)), setFolderMenu(null))}>
                {UI.removeFolder}
              </button>
            </div>
          </div>
        )}
        <button className="sidebar-row" title={UI.workTogether} data-tour="share" onClick={() => setShareOpen(true)}>
          <Users size={16} />
          {!collapsed && <span>{UI.workTogether}</span>}
          {!collapsed && <PresenceDots />}
        </button>
        {shareOpen && <ShareDialog onClose={() => setShareOpen(false)} />}
        {themeOpen && <ProjectThemeDialog onClose={() => setThemeOpen(false)} />}
        {backupsOpen && <ProjectBackupsDialog onClose={() => setBackupsOpen(false)} />}
        <GitSyncRow collapsed={collapsed} />
        {closing && <CloseToolDialog manifest={closing} onDone={(c) => void finishClose(c)} />}
        {restoring && <RestoreToolDialog manifest={restoring} onDone={(c) => void finishRestore(c)} />}
        {moreOpen && (
          <>
            <button className="sidebar-row" title={UI.projectLook} data-tour="project-look" onClick={() => setThemeOpen(true)}>
              <Palette size={16} />
              {!collapsed && <span>{UI.projectLook}</span>}
            </button>
            <button className="sidebar-row" title={UI.backupsHint} onClick={() => setBackupsOpen(true)}>
              <ArchiveRestore size={16} />
              {!collapsed && <span>{UI.backups}</span>}
            </button>
            <button className="sidebar-row" title={UI.raritiesHint} onClick={openRarities}>
              <Gem size={16} />
              {!collapsed && <span>{UI.rarities}</span>}
            </button>
            <button className="sidebar-row" title={UI.designBookHint} onClick={openDesignBook}>
              <BookOpen size={16} />
              {!collapsed && <span>{UI.designBook}</span>}
            </button>
            <button className="sidebar-row" title={UI.engineHint} onClick={() => useEngineExport.setState({ open: true })}>
              <Boxes size={16} />
              {!collapsed && <span>{UI.engineExport}</span>}
            </button>
            <button className="sidebar-row" title={UI.settings} onClick={openSettings}>
              <Settings size={16} />
              {!collapsed && <span>{UI.settings}</span>}
            </button>
          </>
        )}
        <button className="sidebar-row" title={UI.help} data-tour="help" onClick={() => useHelp.getState().openReport()}>
          <CircleHelp size={16} />
          {!collapsed && <span>{UI.help}</span>}
        </button>
        <button
          className="sidebar-row"
          title={collapsed ? UI.expandSidebar : UI.collapseSidebar}
          onClick={() => updateMeta({ sidebarCollapsed: !collapsed })}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          {!collapsed && <span>{UI.collapse}</span>}
        </button>
      </div>
    </nav>
  )
}


/** Back and forward through jumps between entries and tools (Alt+Left / Alt+Right). */
function JumpButtons() {
  useLang() // texts follow a language switch
  const canBack = useJumpHistory((h) => h.back.length > 0)
  const canForward = useJumpHistory((h) => h.forward.length > 0)
  return (
    <div className="sidebar-jump">
      <button className="icon-btn" title={UI.backHint} aria-label={UI.back} disabled={!canBack} onClick={jumpBack}>
        <ArrowLeft size={15} />
      </button>
      <button className="icon-btn" title={UI.forwardHint} aria-label={UI.forward} disabled={!canForward} onClick={jumpForward}>
        <ArrowRight size={15} />
      </button>
    </div>
  )
}

/** The Add tool menu, with a search field: type to filter by name or description, Enter adds the first match. */
function AddToolMenu({ style, available, onAdd, onClose }: { style: React.CSSProperties; available: ComponentManifest[]; onAdd(m: ComponentManifest): void; onClose(): void }) {
  useLang() // texts follow a language switch
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const offered = available.filter((m) => !MOVED_TOOLS[m.type])
  const matches = (m: ComponentManifest) => `${m.name} ${m.description} ${toolUseWhen(m.type) ?? ''}`.toLowerCase().includes(q)
  const groups = TOOL_GROUPS.map((g) => ({ ...g, tools: offered.filter((m) => toolGroup(m.type) === g.id && (!q || matches(m))) })).filter((g) => g.tools.length)
  const shown = groups.flatMap((g) => g.tools)
  const moved = q ? available.filter((m) => MOVED_TOOLS[m.type] && m.name.toLowerCase().includes(q)) : []
  return (
    <div className="menu sidebar-add-menu" style={{ position: 'fixed', overflowY: 'auto', ...style }} onMouseDown={(e) => e.stopPropagation()}>
      {offered.length > 0 && (
        <input
          className="input sidebar-add-search"
          placeholder={UI.searchTools}
          aria-label={UI.searchToolsLabel}
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && shown[0]) onAdd(shown[0])
            else if (e.key === 'Escape') {
              e.preventDefault()
              onClose()
            }
          }}
        />
      )}
      {groups.map((g) => (
        <div key={g.id} className="sidebar-add-group" role="group" aria-label={groupName(g.id, g.name)}>
          <div className="sidebar-add-heading">{groupName(g.id, g.name)}</div>
          {g.tools.map((m) => (
            <button key={m.type} title={m.description} onClick={() => onAdd(m)}>
              <span>{m.name}</span>
              {toolUseWhen(m.type) && <span className="sidebar-add-when">{UI.forWhen(toolUseWhen(m.type)!)}</span>}
            </button>
          ))}
        </div>
      ))}
      {moved.map((m) => (
        <div key={m.type} className="sidebar-menu-note">
          {UI.moved(m.name, MOVED_TOOLS[m.type]!)}
        </div>
      ))}
      {offered.length === 0 && <div className="sidebar-menu-note">{UI.allAdded}</div>}
      {offered.length > 0 && shown.length === 0 && moved.length === 0 && <div className="sidebar-menu-note">{UI.noMatch}</div>}
    </div>
  )
}

