import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getFs } from '@/core/fs'
import { newId, type ComponentType } from '@/core/model'
import { defaultProjectsDir } from '@/core/project'
import { allManifests } from '@/core/registry'
import { useAppStore, useProjectStore, useSettings } from '@/core/state'
import { promptDialog } from '@/shared/dialogs'
import { useLang } from '@/shared/i18n'
import { UI } from './launcherText'
import { applyTemplate, presetTemplate, TEMPLATES, type Template } from './templates'
import { shownTool } from '../editor/optionalTools'
import './launcher.css'

/** Three-step new project flow (spec 5, NP-1..NP-6). */
export function NewProjectWizard() {
  useLang() // texts follow a language switch
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [components, setComponents] = useState<ComponentType[]>([])
  const [template, setTemplate] = useState<Template | null>(null)
  const [location, setLocation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [saved, setSaved] = useState<string | null>(null)
  const presets = useSettings((s) => s.projectPresets)
  const manifests = allManifests().filter((m) => shownTool(m.type))
  // v0.20: the user's own presets come after the built-in ones; the search box filters both and the tools.
  const templates = [...TEMPLATES, ...presets.map(presetTemplate)]
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (text: string) => words.every((w) => text.toLowerCase().includes(w))
  const shownTemplates = templates.filter((t) => matches(`${t.name} ${t.description} ${t.genre}`))
  const shownManifests = manifests.filter((m) => matches(`${m.name} ${m.description}`))

  const saveAsPreset = async () => {
    const presetName = (await promptDialog(UI.presetName, name.trim() ? UI.presetDefault(name.trim()) : ''))?.trim()
    if (!presetName) return
    const settings = useSettings.getState()
    settings.update({ projectPresets: [...settings.projectPresets, { id: newId(), name: presetName, description: description.trim(), components, tasks: [] }] })
    setSaved(presetName)
  }

  useEffect(() => {
    void defaultProjectsDir().then(setLocation)
  }, [])

  const cancel = () => useAppStore.getState().go('launcher')
  const canNext = step !== 0 || name.trim().length > 0

  const finish = async () => {
    setBusy(true)
    setError(null)
    try {
      await useProjectStore.getState().create({ name, description, components, parentDir: location || undefined })
      const root = useProjectStore.getState().root
      if (template && root) await applyTemplate(root, template)
      useAppStore.getState().go('editor')
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const next = () => {
    if (!canNext) return
    if (step < 2) setStep(step + 1)
    else void finish()
  }

  return (
    <div className="wizard">
      <form
        className="wizard-card"
        onSubmit={(e) => {
          e.preventDefault()
          next()
        }}
      >
        <div className="wizard-steps" aria-label={UI.step(step + 1)}>
          {[0, 1, 2].map((i) => (
            <span key={i} className={i <= step ? 'done' : ''} />
          ))}
        </div>

        {step === 0 && (
          <>
            <h2>{UI.nameTitle}</h2>
            <input className="input" autoFocus placeholder={UI.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} />
            <div className="location-row">
              <span>{UI.savedIn}</span>
              <code title={location}>{location}</code>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={async () => {
                  const picked = await getFs().pickFolder(UI.chooseWhere)
                  if (picked) setLocation(picked)
                }}
              >
                {UI.change}
              </button>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h2>{UI.descTitle}</h2>
            <p className="muted">{UI.descHint}</p>
            <textarea className="input" autoFocus rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </>
        )}

        {step === 2 && (
          <>
            <h2>{UI.toolsTitle}</h2>
            <p className="muted">{UI.toolsHint}</p>
            <label className="launcher-search">
              <Search size={15} />
              <input className="input" type="search" placeholder={UI.searchTools} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
            </label>
            {words.length > 0 && shownTemplates.length + shownManifests.length === 0 && <p className="muted">{UI.nothingMatches(query)}</p>}
            <div className="template-row">
              {shownTemplates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  title={t.description}
                  className={`template-chip${template?.id === t.id ? ' on' : ''}${t.id.startsWith('custom:') ? ' custom' : ''}`}
                  onClick={() => {
                    setTemplate(template?.id === t.id ? null : t)
                    if (template?.id !== t.id) setComponents(t.components.filter((c) => manifests.some((m) => m.type === c)))
                  }}
                >
                  {t.name}
                </button>
              ))}
            </div>
            {template && !template.id.startsWith('custom:') && <p className="muted">{template.description} {UI.genreNote}</p>}
            {template?.id.startsWith('custom:') && template.description && <p className="muted">{template.description}</p>}
            <div className="component-checklist">
              {shownManifests.map((m) => (
                <label key={m.type} title={m.description}>
                  <input
                    type="checkbox"
                    checked={components.includes(m.type)}
                    onChange={(e) =>
                      setComponents(e.target.checked ? [...components, m.type] : components.filter((c) => c !== m.type))
                    }
                  />
                  <m.icon size={16} />
                  <span>{m.name}</span>
                </label>
              ))}
            </div>
            <div>
              <button type="button" className="btn btn-ghost" onClick={() => setComponents(manifests.map((m) => m.type))}>
                {UI.selectAll}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setComponents([])}>
                {UI.clear}
              </button>
              <button type="button" className="btn btn-ghost" disabled={!components.length} title={UI.presetHint} onClick={() => void saveAsPreset()}>
                {UI.savePreset}
              </button>
              {saved && <span className="muted"> {UI.saved(saved)}</span>}
            </div>
          </>
        )}

        {error && <div className="launcher-error">{error}</div>}

        <div className="wizard-footer">
          <button type="button" className="btn btn-ghost" onClick={cancel}>
            {UI.cancel}
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {step > 0 && (
              <button type="button" className="btn" onClick={() => setStep(step - 1)}>
                {UI.back}
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={!canNext || busy}>
              {step < 2 ? UI.next : busy ? UI.creating : UI.create}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
