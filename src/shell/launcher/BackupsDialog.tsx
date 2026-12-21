import { useEffect, useState } from 'react'
import { listBackups, restoreBackup, type BackupInfo } from '@/core/backups'
import type { RecentProject } from '@/core/model'
import { computeStats, upsertRecent } from '@/core/project'
import { confirmDialog } from '@/shared/dialogs'
import { Modal } from '@/shared/ui'
import { useLang } from '@/shared/i18n'
import { UI } from './launcherText'


/** Pick one of a project's rolling backups and restore it (spec 3.5). */
export function BackupsDialog({ project, onClose, onRestored }: { project: RecentProject; onClose: () => void; onRestored: () => void }) {
  useLang() // texts follow a language switch
  const [backups, setBackups] = useState<BackupInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    listBackups(project.path)
      .then(setBackups)
      .catch((e: Error) => setError(e.message))
  }, [project.path])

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
      await restoreBackup(project.path, b.id)
      await upsertRecent({ ...project, stats: await computeStats(project.path) })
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
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>
          {UI.close}
        </button>
      </div>
    </Modal>
  )
}
