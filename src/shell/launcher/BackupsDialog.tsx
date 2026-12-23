/** Backups of a project: the list from the start screen, and inside a project with "Back up now". */
import { useEffect, useState } from 'react'
import { createBackup, listBackups, restoreBackup, type BackupInfo } from '@/core/backups'
import type { RecentProject } from '@/core/model'
import { computeStats, readRecents, upsertRecent } from '@/core/project'
import { flushAll, useAppStore, useProjectStore } from '@/core/state'
import { backToProjects } from '../editor/actions'
import { confirmDialog } from '@/shared/dialogs'
import { Modal } from '@/shared/ui'
import { useLang } from '@/shared/i18n'
import { UI } from './launcherText'


/** Pick one of a project's rolling backups and restore it (spec 3.5). */
export function BackupsDialog({ project, onClose, onRestored, inProject }: { project: RecentProject; onClose: () => void; onRestored: () => void; inProject?: boolean }) {
  useLang() // texts follow a language switch
  const [backups, setBackups] = useState<BackupInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const reload = () =>
    listBackups(project.path)
      .then(setBackups)
      .catch((e: Error) => setError(e.message))
  useEffect(() => void reload(), [project.path])

  const backUpNow = async () => {
    setBusy(true)
    try {
      await flushAll()
      setNote((await createBackup(project.path, 'manual')) ? UI.backedUp : UI.nothingNew)
      await reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const restore = async (b: BackupInfo) => {
    const when = new Date(b.createdAt).toLocaleString()
    const ok = await confirmDialog({
      title: UI.restoreQ(project.name),
      message: UI.restoreMsg(when),
      confirmLabel: UI.restore,
    })
    if (!ok) return
    setBusy(true)
    try {
      // An open project is closed first (it saves), so nothing open writes over the restored files.
      if (inProject) await backToProjects()
      await restoreBackup(project.path, b.id)
      await upsertRecent({ ...project, stats: await computeStats(project.path) })
      if (inProject) {
        await useProjectStore.getState().open(project.path)
        useAppStore.getState().go('editor')
      }
      onRestored()
      onClose()
    } catch (e) {
      setError(UI.couldNotRestore((e as Error).message))
      setBusy(false)
    }
  }

  return (
    <Modal onClose={onClose}>
      <h3>{UI.backupsOf(project.name)}</h3>
      <p className="muted">{UI.backupsHint}</p>
      {error && <div className="launcher-error">{error}</div>}
      {backups?.length === 0 && <p className="muted">{UI.noBackups}</p>}
      {backups && backups.length > 0 && (
        <ul className="launcher-backups">
          {backups.map((b) => (
            <li key={b.id}>
              <span>
                {new Date(b.createdAt).toLocaleString()}
                <span className="muted"> · {UI.reasons[b.reason] ?? b.reason}</span>
              </span>
              <button className="btn" disabled={busy} onClick={() => void restore(b)}>
                {UI.restore}
              </button>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="muted" role="status">{note}</p>}
      <div className="modal-actions">
        {inProject && (
          <button className="btn btn-primary" disabled={busy} onClick={() => void backUpNow()}>
            {UI.backUpNow}
          </button>
        )}
        <button className="btn" onClick={onClose}>
          {UI.close}
        </button>
      </div>
    </Modal>
  )
}

/** Backups of the open project (sidebar Show more, Ctrl+K). */
export function ProjectBackupsDialog({ onClose }: { onClose: () => void }) {
  const root = useProjectStore((s) => s.root)
  const meta = useProjectStore((s) => s.meta)
  const [project, setProject] = useState<RecentProject | null>(null)
  useEffect(() => {
    if (!root || !meta) return
    void readRecents().then((list) =>
      setProject(list.find((p) => p.path === root) ?? { path: root, name: meta.name, description: meta.description, lastOpened: new Date().toISOString(), stats: { words: 0, images: 0 } }),
    )
  }, [root, meta])
  return project ? <BackupsDialog project={project} inProject onClose={onClose} onRestored={() => {}} /> : null
}
