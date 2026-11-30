import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { EFFORTS, MODEL_ALIASES } from '../../../shared/types'
import type { AgentStart, Effort, ModelAlias } from '../../../shared/types'
import { advise, EFFORT_INFO, MODEL_INFO } from '../advisor'
import { folderLabel, plainError } from '../format'
import { Icon } from './Icon'

interface Props {
  /** folders of running agents, most recent first */
  folders: string[]
  initialFolder?: string
  /** card: files a board card (Add to Todo, or Start now) instead of starting a bare agent */
  kind?: 'agent' | 'card'
  /** `now` is false for "Add to Todo"; `isolate`: cards only, its own git worktree and branch */
  onStart: (cwd: string, start: AgentStart, now: boolean, isolate: boolean) => void
  onClose: () => void
}

/** Follow the advisor: the default, and what most tasks need. */
const AUTO = 'auto'
const MODEL_OPTIONS = [AUTO, ...MODEL_ALIASES] as const
const EFFORT_OPTIONS = [AUTO, ...EFFORTS] as const
const NAME_WORDS = 4
const NAME_MAX_CHARS = 40

function suggestName(task: string): string {
  const words = task.trim().split(/\s+/).slice(0, NAME_WORDS).join(' ')
  return words.length > NAME_MAX_CHARS ? `${words.slice(0, NAME_MAX_CHARS).trimEnd()}…` : words
}

interface SegmentedProps<T extends string> {
  legend: string
  name: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  label: (option: T) => string
  blurb?: (option: T) => string
}

function Segmented<T extends string>(props: SegmentedProps<T>): React.JSX.Element {
  const { legend, name, options, value, onChange, label, blurb } = props
  return (
    <fieldset className="dlg-field">
      <legend className="dlg-label">{legend}</legend>
      <div className={`dlg-seg dlg-seg-${options.length}`}>
        {options.map((option) => (
          <label key={option} className="dlg-seg-item">
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
            />
            <span className="dlg-seg-title">{label(option)}</span>
            {blurb && <span className="dlg-seg-blurb">{blurb(option)}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function NewAgentDialog({
  folders,
  initialFolder,
  kind = 'agent',
  onStart,
  onClose
}: Props): React.JSX.Element {
  const titleId = useId()
  const taskId = useId()
  const folderId = useId()
  const nameId = useId()
  const taskRef = useRef<HTMLTextAreaElement>(null)

  const [folder, setFolder] = useState(initialFolder ?? folders[0] ?? '')
  const [task, setTask] = useState('')
  const [name, setName] = useState('')
  const [isolate, setIsolate] = useState(true)
  const [modelChoice, setModelChoice] = useState<ModelAlias | null>(null)
  const [effortChoice, setEffortChoice] = useState<Effort | null>(null)
  const [pickError, setPickError] = useState<string | null>(null)

  const advice = useMemo(() => advise(task), [task])
  const model = modelChoice ?? advice.model
  const effort = effortChoice ?? advice.effort
  const folderOptions = useMemo(
    () => [...new Set([folder, ...folders])].filter((f) => f !== ''),
    [folder, folders]
  )

  useEffect(() => {
    taskRef.current?.focus()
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

  const isCard = kind === 'card'
  const canSubmit = folder !== '' && (!isCard || task.trim() !== '')

  const finish = (now: boolean): void => {
    if (!canSubmit) return
    const trimmedTask = task.trim()
    const trimmedName = name.trim()
    onStart(
      folder,
      {
        model,
        effort,
        ...(trimmedTask ? { task: trimmedTask } : {}),
        ...(trimmedName ? { name: trimmedName } : {})
      },
      now,
      isCard && isolate
    )
  }

  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    finish(true)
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
          {isCard ? 'New card' : 'New agent'}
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
          <label className="dlg-label" htmlFor={taskId}>
            Task
          </label>
          <textarea
            id={taskId}
            ref={taskRef}
            className="dlg-textarea"
            rows={3}
            placeholder="What should it do? e.g. Add cursor pagination to the orders list"
            value={task}
            onChange={(e) => setTask(e.target.value)}
          />
        </div>

        <div className="dlg-advice" aria-live="polite">
          <p>
            {modelChoice || effortChoice ? 'Auto would pick' : 'Auto picks'}:{' '}
            {MODEL_INFO[advice.model].label}, {advice.effort} effort
          </p>
          <p className="note">{advice.reason}</p>
          <p className="dlg-price">{MODEL_INFO[advice.model].price}</p>
        </div>

        <Segmented
          legend="Model"
          name="model"
          options={MODEL_OPTIONS}
          value={modelChoice ?? AUTO}
          onChange={(v) => setModelChoice(v === AUTO ? null : v)}
          label={(m) => (m === AUTO ? 'Auto' : MODEL_INFO[m].label)}
          blurb={(m) =>
            m === AUTO ? `Picks ${MODEL_INFO[advice.model].label}` : MODEL_INFO[m].blurb
          }
        />

        <Segmented
          legend="Effort"
          name="effort"
          options={EFFORT_OPTIONS}
          value={effortChoice ?? AUTO}
          onChange={(v) => setEffortChoice(v === AUTO ? null : v)}
          label={(e) => (e === AUTO ? `Auto (${advice.effort})` : e)}
        />
        <p className="note dlg-effort-note">{EFFORT_INFO[effort]}</p>

        <div className="dlg-field">
          <label className="dlg-label" htmlFor={nameId}>
            {isCard ? 'Title' : 'Name'} <span className="muted">(optional)</span>
          </label>
          <input
            id={nameId}
            className="input"
            placeholder={suggestName(task) || 'A short name for the list'}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {isCard && (
          <label className="dlg-check">
            <input
              type="checkbox"
              checked={isolate}
              onChange={(e) => setIsolate(e.target.checked)}
            />
            <span>
              Own branch{' '}
              <span className="muted">
                (git folders: its agent works in a separate worktree on branch pointsman/…, so it
                can’t touch your files or other cards)
              </span>
            </span>
          </label>
        )}

        <div className="dlg-footer">
          <button type="button" className="btn quiet" onClick={onClose}>
            Cancel
          </button>
          {isCard && (
            <button
              type="button"
              className="btn"
              disabled={!canSubmit}
              onClick={() => finish(false)}
            >
              Add to Todo
            </button>
          )}
          <button type="submit" className="btn primary" disabled={!canSubmit}>
            {isCard ? 'Start now' : 'Start agent'}
          </button>
        </div>
      </form>
    </div>
  )
}
