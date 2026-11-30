// A new autopilot: a task that files and starts a board card on a schedule. Model and effort follow the advisor.

import { useEffect, useId, useMemo, useState } from 'react'
import { CADENCES } from '../../../shared/types'
import type { Cadence, NewAutopilot } from '../../../shared/types'
import { advise, MODEL_INFO } from '../advisor'
import { folderLabel, plainError } from '../format'
import { Icon } from './Icon'

interface Props {
  folders: string[]
  onSave: (a: NewAutopilot) => void
  onClose: () => void
}

const CADENCE_LABEL: Record<Cadence, string> = {
  daily: 'Every day',
  weekdays: 'Weekdays',
  weekly: 'Once a week'
}
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DEFAULT_TIME = '09:00'
const MONDAY = 1

export function NewAutopilotDialog({ folders, onSave, onClose }: Props): React.JSX.Element {
  const titleId = useId()
  const ids = { folder: useId(), task: useId(), title: useId(), at: useId(), day: useId() }
  const [folder, setFolder] = useState(folders[0] ?? '')
  const [task, setTask] = useState('')
  const [title, setTitle] = useState('')
  const [cadence, setCadence] = useState<Cadence>('weekdays')
  const [at, setAt] = useState(DEFAULT_TIME)
  const [day, setDay] = useState(MONDAY)
  const [pickError, setPickError] = useState<string | null>(null)
  const advice = useMemo(() => advise(task), [task])
  const options = useMemo(
    () => [...new Set([folder, ...folders])].filter(Boolean),
    [folder, folders]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const choose = async (): Promise<void> => {
    setPickError(null)
    try {
      const picked = await window.pointsman.system.pickFolder()
      if (picked) setFolder(picked)
    } catch (err) {
      setPickError(`Couldn't open the folder picker: ${plainError(err)}`)
    }
  }

  const canSave = folder !== '' && task.trim() !== '' && /^\d\d:\d\d$/.test(at)
  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!canSave) return
    onSave({
      title: title.trim() || task.trim().split('\n')[0].slice(0, 80),
      task: task.trim(),
      cwd: folder,
      model: advice.model,
      effort: advice.effort,
      cadence,
      at,
      ...(cadence === 'weekly' ? { day } : {})
    })
  }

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
          New autopilot
        </h2>
        <p className="note">
          Files a card and starts its agent on schedule, while Pointsman is open. Its work lands in
          Review for you.
        </p>

        <div className="dlg-field">
          <label className="dlg-label" htmlFor={ids.folder}>
            Folder
          </label>
          <div className="dlg-row">
            <select
              id={ids.folder}
              className="input dlg-select"
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
            >
              {folder === '' && (
                <option value="" disabled>
                  Choose a folder
                </option>
              )}
              {options.map((f) => (
                <option key={f} value={f} title={f}>
                  {folderLabel(f)}
                </option>
              ))}
            </select>
            <button type="button" className="btn quiet" onClick={() => void choose()}>
              <Icon name="folder" size={14} />
              Choose…
            </button>
          </div>
          {pickError && <p className="error">{pickError}</p>}
        </div>

        <div className="dlg-field">
          <label className="dlg-label" htmlFor={ids.task}>
            Task
          </label>
          <textarea
            id={ids.task}
            className="dlg-textarea"
            rows={3}
            autoFocus
            placeholder="e.g. Check for outdated dependencies and list the risky ones. Don't change anything."
            value={task}
            onChange={(e) => setTask(e.target.value)}
          />
          <p className="note">
            Runs on {MODEL_INFO[advice.model].label}, {advice.effort} effort. {advice.reason}
          </p>
        </div>

        <div className="dlg-field">
          <label className="dlg-label" htmlFor={ids.title}>
            Title <span className="muted">(optional)</span>
          </label>
          <input
            id={ids.title}
            className="input"
            value={title}
            placeholder="Shown on the board"
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <fieldset className="dlg-field">
          <legend className="dlg-label">When</legend>
          <div className="dlg-row ap-when">
            <select
              className="input"
              aria-label="How often"
              value={cadence}
              onChange={(e) => setCadence(e.target.value as Cadence)}
            >
              {CADENCES.map((c) => (
                <option key={c} value={c}>
                  {CADENCE_LABEL[c]}
                </option>
              ))}
            </select>
            {cadence === 'weekly' && (
              <select
                id={ids.day}
                className="input"
                aria-label="Day"
                value={day}
                onChange={(e) => setDay(Number(e.target.value))}
              >
                {DAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
            )}
            <label className="sr-only" htmlFor={ids.at}>
              Time
            </label>
            <input
              id={ids.at}
              className="input"
              type="time"
              value={at}
              required
              onChange={(e) => setAt(e.target.value)}
            />
          </div>
        </fieldset>

        <div className="dlg-footer">
          <button type="button" className="btn quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!canSave}>
            Save autopilot
          </button>
        </div>
      </form>
    </div>
  )
}
