// New team: a folder and a mission for the lieutenant. Soldiers come later, when it asks or you add them.

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { MODEL_ALIASES } from '../../../shared/types'
import type { Effort, ModelAlias, Battalion } from '../../../shared/types'
import { advise, MODEL_INFO } from '../advisor'
import { folderLabel, plainError } from '../format'
import { Icon } from './Icon'

interface Props {
  /** folders of running agents, most recent first */
  folders: string[]
  initialFolder?: string
  onStart: (
    cwd: string,
    mission: string,
    start: { model?: ModelAlias; effort?: Effort },
    battalion?: Battalion
  ) => void
  onClose: () => void
  /** battalions that exist, to join one */
  battalions?: Battalion[]
}

/** Follow the advisor: the default. */
const AUTO = 'auto'
const MODEL_OPTIONS = [AUTO, ...MODEL_ALIASES] as const
type ModelOption = (typeof MODEL_OPTIONS)[number]

export function NewTeamDialog({
  battalions,
  folders,
  initialFolder,
  onStart,
  onClose
}: Props): React.JSX.Element {
  const titleId = useId()
  const folderId = useId()
  const missionId = useId()
  const missionRef = useRef<HTMLTextAreaElement>(null)

  const [folder, setFolder] = useState(initialFolder ?? folders[0] ?? '')
  const [mission, setMission] = useState('')
  const [unit, setUnit] = useState('')
  const [objective, setObjective] = useState('')
  const known = battalions?.find((b) => b.name === unit.trim())
  const [modelChoice, setModelChoice] = useState<ModelAlias | null>(null)
  const [pickError, setPickError] = useState<string | null>(null)

  const advice = useMemo(() => advise(mission), [mission])
  const folderOptions = useMemo(
    () => [...new Set([folder, ...folders])].filter((f) => f !== ''),
    [folder, folders]
  )
  const trimmedMission = mission.trim()

  useEffect(() => {
    missionRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const chooseFolder = async (): Promise<void> => {
    setPickError(null)
    try {
      const picked = await window.pointsman.system.pickFolder()
      if (picked) setFolder(picked)
    } catch (err) {
      setPickError(`Couldn't open the folder picker: ${plainError(err)}`)
    }
  }

  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!folder || !trimmedMission) return
    const name = unit.trim()
    onStart(
      folder,
      trimmedMission,
      { model: modelChoice ?? advice.model, effort: advice.effort },
      name ? { name, objective: objective.trim() || known?.objective } : undefined
    )
  }

  const pickModel = (option: ModelOption): void => setModelChoice(option === AUTO ? null : option)

  return (
    <div
      className="dlg-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <form
        className="dlg"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={submit}
      >
        <h2 id={titleId} className="dlg-title">
          New team
        </h2>

        <div className="dlg-field">
          <label className="dlg-label" htmlFor={folderId}>
            Folder
          </label>
          <div className="dlg-row">
            <select
              id={folderId}
              className="input dlg-select"
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
            >
              {folder === '' && (
                <option value="" disabled>
                  Choose a folder
                </option>
              )}
              {folderOptions.map((f) => (
                <option key={f} value={f} title={f}>
                  {folderLabel(f)}
                </option>
              ))}
            </select>
            <button type="button" className="btn quiet" onClick={() => void chooseFolder()}>
              <Icon name="folder" size={14} />
              Choose…
            </button>
          </div>
          {pickError && <p className="error">{pickError}</p>}
        </div>

        <div className="dlg-field">
          <label className="dlg-label" htmlFor={missionId}>
            Mission
          </label>
          <textarea
            id={missionId}
            ref={missionRef}
            className="dlg-textarea"
            rows={3}
            placeholder="What should this team get done? e.g. Ship cursor pagination for orders, with tests and docs"
            value={mission}
            onChange={(e) => setMission(e.target.value)}
          />
        </div>

        <div className="dlg-field">
          <label className="dlg-label" htmlFor={`${missionId}-unit`}>
            Battalion{' '}
            <span className="muted">
              (optional: teams in one battalion share an objective and talk)
            </span>
          </label>
          <input
            id={`${missionId}-unit`}
            className="input"
            list={`${missionId}-units`}
            placeholder="e.g. Launch"
            maxLength={60}
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          />
          <datalist id={`${missionId}-units`}>
            {(battalions ?? []).map((b) => (
              <option key={b.name} value={b.name} />
            ))}
          </datalist>
          {unit.trim() && !known && (
            <input
              className="input"
              placeholder="Its objective, e.g. Ship the new checkout by Friday"
              maxLength={300}
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              aria-label="Battalion objective"
            />
          )}
          {known?.objective && <p className="note">Objective: {known.objective}</p>}
        </div>

        <div className="dlg-advice" aria-live="polite">
          <p>
            {modelChoice ? 'Auto would pick' : 'Auto picks'}: {MODEL_INFO[advice.model].label},{' '}
            {advice.effort} effort
          </p>
          <p className="note">{advice.reason}</p>
          <p className="dlg-price">{MODEL_INFO[modelChoice ?? advice.model].price}</p>
        </div>

        <fieldset className="dlg-field">
          <legend className="dlg-label">Lieutenant model</legend>
          <div className={`dlg-seg dlg-seg-${MODEL_OPTIONS.length}`}>
            {MODEL_OPTIONS.map((option) => (
              <label key={option} className="dlg-seg-item">
                <input
                  type="radio"
                  className="sr-only"
                  name="team-model"
                  value={option}
                  checked={option === (modelChoice ?? AUTO)}
                  onChange={() => pickModel(option)}
                />
                <span className="dlg-seg-title">
                  {option === AUTO ? 'Auto' : MODEL_INFO[option].label}
                </span>
                <span className="dlg-seg-blurb">
                  {option === AUTO
                    ? `Picks ${MODEL_INFO[advice.model].label}`
                    : MODEL_INFO[option].blurb}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="dlg-footer">
          <button type="button" className="btn quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!folder || !trimmedMission}>
            Start team
          </button>
        </div>
      </form>
    </div>
  )
}
