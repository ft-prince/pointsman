// Shapes shared by the main process (which reads the agent's local files) and the renderer.

export type Light = 'working' | 'waiting' | 'stuck' | 'idle'

/** Tokens one session used with one model (each reply counted once, even if logged in several lines). */
export interface TokenCounts {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

/** One step in an agent's live feed: your request, a tool call, an error, or what it said. */
export type FeedKind = 'you' | 'tool' | 'error' | 'said'

export interface FeedItem {
  at?: number
  kind: FeedKind
  /** one line, already shortened; tool steps use the "Tool · detail" label form */
  text: string
}

export interface SessionView {
  pid: number
  sessionId: string
  name: string
  cwd: string
  project: string
  /** "terminal", "desktop", or whatever entrypoint the agent reports */
  source: string
  branch?: string
  light: Light
  /** raw status the agent wrote (busy / idle / …) */
  status: string
  /** last file any tool touched (read or edit) */
  currentFile?: string
  /** short label of the last tool call, e.g. "Bash · npm test" */
  lastTool?: string
  lastActivityAt?: number
  /** files edited in the recent window, newest first */
  editedFiles: string[]
  stuckReason?: string
  /** model id from the newest reply, e.g. "claude-opus-5-5" */
  model?: string
  /** the last steps, oldest first (at most 15) */
  recent?: FeedItem[]
  /** tokens used over the whole session, by model id */
  usage?: Record<string, TokenCounts>
}

/** Two or more sessions edited the same file recently. */
export interface FileCollision {
  file: string
  sessionIds: string[]
}

/** Two or more active sessions are working in the same folder. */
export interface SharedFolder {
  cwd: string
  sessionIds: string[]
}

/** An order the commander proposes for one agent. Nothing is sent until the user presses Send. */
export interface Proposal {
  id: string
  sessionId: string
  /** the agent's name, filled in by Pointsman from the live session */
  name: string
  text: string
  /** why the commander wants it, in its words */
  reason?: string
  at: number
}

export interface RadarSnapshot {
  at: number
  sessions: SessionView[]
  collisions: FileCollision[]
  sharedFolders: SharedFolder[]
  /** the commander's pending order proposals (only for live sessions) */
  proposals?: Proposal[]
  teams?: Team[]
  battalions?: Battalion[]
  cards?: Card[]
  autopilots?: Autopilot[]
}

// ---------- journey ----------

/** Everything the agent did between two of your prompts. */
export interface JourneyLeg {
  /** [tool, count], most used first */
  tools: [string, number][]
  files: string[]
  errors: number
  /** why this leg looks stuck, if it does */
  held?: string
}

/** One of your prompts, and the leg that followed it. */
export interface JourneyStop {
  prompt: string
  at?: number
  leg: JourneyLeg
  /** the agent's last words before your next prompt */
  reply?: string
}

export interface Journey {
  sessionId: string
  stops: JourneyStop[]
  /** older stops were dropped to keep the drawing readable */
  truncated: boolean
}

// ---------- today ----------

export interface PlanItem {
  id: string
  subject: string
  status: 'pending' | 'in_progress' | 'completed'
}

/** One live session's own task list, for the whiteboard. */
export interface AgentPlan {
  sessionId: string
  name: string
  project: string
  items: PlanItem[]
}

// ---------- toolbox ----------

export interface SkillInfo {
  name: string
  description: string
  /** "you" for your own skills, else the plugin id */
  source: string
  /** times used in the scanned history */
  uses: number
}

export interface PluginInfo {
  id: string
  version: string
  enabled: boolean
  skills: number
}

export interface McpInfo {
  name: string
  source: string
}

export interface MissingTool {
  tool: string
  count: number
  install: string
}

export interface Inventory {
  skills: SkillInfo[]
  plugins: PluginInfo[]
  mcp: McpInfo[]
  missing: MissingTool[]
  scannedAt: number
  scannedFiles: number
  scanDays: number
}

export type SearchKind = 'skill' | 'plugin' | 'mcp'

export interface RepoHit {
  fullName: string
  description: string
  stars: number
  url: string
  updatedAt: string
}

// ---------- console ----------

/** Model aliases the agent CLI accepts for --model. */
export type ModelAlias = 'haiku' | 'sonnet' | 'opus' | 'fable'
export const MODEL_ALIASES: readonly ModelAlias[] = ['haiku', 'sonnet', 'opus', 'fable']

/** Levels the agent CLI accepts for --effort. */
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'
export const EFFORTS: readonly Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']

export interface AgentStart {
  task?: string
  model?: ModelAlias
  effort?: Effort
  /** session display name (--name) */
  name?: string
  /** the always-on helper: main adds its standing instructions */
  assistant?: boolean
  /** pick up an earlier session where it left off (--resume <id>); a session id (uuid) */
  resume?: string
  /** main only (never accepted over IPC): extra standing instructions, e.g. a team member's role */
  system?: string
}

// ---------- teams ----------

export type Role = 'lieutenant' | 'soldier'
/** auto: messages and new soldiers go through on their own (within the guards); ask: each waits for the user */
export type TeamMode = 'auto' | 'ask'
export const TEAM_MODES: readonly TeamMode[] = ['auto', 'ask']

export interface TeamMember {
  /** unique within the team, e.g. "lieutenant", "soldier-2"; how agents address each other */
  name: string
  role: Role
  ptyId: string
  /** the dock shell's pid (the agent is exec'd, so it's also the agent's pid) */
  pid: number
  /** who it reports to */
  parent?: string
  task?: string
  /** false once its tab ended */
  alive: boolean
  /** when its tab started (ms); an agent that has no session a while later is stuck on a question in its tab */
  startedAt?: number
}

export interface TeamMessage {
  id: string
  from: string
  to: string
  text: string
  at: number
  /** delivered: typed into the agent; queued: goes in once the agent is back at its prompt; waiting: needs the
   * user's Send (ask mode); held: stopped by a guard */
  status: 'delivered' | 'queued' | 'waiting' | 'held'
  /** why it was held, or what a spawn request asked for */
  note?: string
  /** a lieutenant asking for a new soldier with this task */
  spawn?: string
}

/** A group of teams working toward one objective; their lieutenants can message each other. */
export interface Battalion {
  name: string
  objective?: string
}

export interface Team {
  id: string
  /** the battalion it belongs to, by name */
  battalion?: string
  mission: string
  cwd: string
  project: string
  mode: TeamMode
  members: TeamMember[]
  /** newest last, at most 50 */
  log: TeamMessage[]
}

export type PtyKind = 'shell' | 'agent' | 'assistant'

export interface PtyRequest {
  /** folder to start in; defaults to home. Must be an existing directory. */
  cwd?: string
  /** typed into the shell after it starts (e.g. a suggested install command) */
  command?: string
  /** press Enter after typing `command`; false = you review it and press Enter yourself */
  run?: boolean
  /** start the coding agent in this shell (main builds and quotes the command) */
  agent?: AgentStart
  title?: string
}

export interface PtyInfo {
  id: string
  title: string
  cwd: string
  /** set for team agents started by main */
  team?: string
  /** the shell's process id; agents started in it are its children */
  pid: number
  kind: PtyKind
}

/** A session that isn't running any more, from the last days of transcripts: can be resumed. */
export interface RecentSession {
  sessionId: string
  /** the session's name if it had one, else your first prompt, shortened */
  title: string
  cwd: string
  project: string
  lastActivityAt: number
  model?: string
  /** how many prompts you gave it */
  prompts: number
}

/** Something the menu-bar menu asks the window to do. */
export type UiCommand =
  | { kind: 'newAgent' }
  | { kind: 'showTab'; ptyId: string }
  | { kind: 'view'; view: 'agents' | 'board' | 'ports' | 'discover' | 'tools' }

/** A program listening on a TCP port on this Mac. */
export interface PortInfo {
  port: number
  /** "127.0.0.1", "*", "[::1]"… */
  address: string
  pid: number
  /** short program name, e.g. "node" */
  process: string
  /** full command line, shortened */
  command: string
  /** the folder it runs in */
  cwd?: string
  /** the agent it runs under, when one of its parent processes is a live agent session */
  agent?: { sessionId: string; name: string }
}

/** Where an order was typed: a dock tab, a Terminal tab or an iTerm session. */
export interface SendResult {
  via: 'dock' | 'terminal' | 'iterm'
}

/** Where Go landed: a dock tab (ptyId) when the agent runs inside Pointsman, else its own app. */
export interface FocusResult {
  ptyId?: string
}

// ---------- discover ----------

export type TrendingTopic = 'plugins' | 'skills' | 'mcp' | 'agents'

export type RepoSort = 'stars' | 'updated' | 'forks'
export const REPO_SORTS: readonly RepoSort[] = ['stars', 'updated', 'forks']
export const REPO_LANGUAGES = [
  'TypeScript',
  'JavaScript',
  'Python',
  'Go',
  'Rust',
  'Swift',
  'Kotlin',
  'Java',
  'Shell'
] as const
export type RepoLanguage = (typeof REPO_LANGUAGES)[number]

/** How GitHub results are narrowed and ordered. */
export interface RepoFilter {
  sort: RepoSort
  /** 0 = any */
  minStars: number
  language?: RepoLanguage
}
export const TRENDING_TOPICS: readonly TrendingTopic[] = ['plugins', 'skills', 'mcp', 'agents']

// ---------- board ----------

/** Todo: waiting to start. Running: its agent is on it. Review: its turn ended, your call. Done: you accepted it. */
export type CardColumn = 'todo' | 'running' | 'review' | 'done'
export const CARD_COLUMNS: readonly CardColumn[] = ['todo', 'running', 'review', 'done']

/** A task on the board, worked by one agent in a dock tab. Stored in Pointsman's data folder. */
export interface Card {
  id: string
  title: string
  task: string
  cwd: string
  project: string
  column: CardColumn
  model?: ModelAlias
  effort?: Effort
  createdAt: number
  startedAt?: number
  finishedAt?: number
  /** its dock tab and agent while it runs (the agent is exec'd, so tab pid == agent pid) */
  ptyId?: string
  pid?: number
  sessionId?: string
  /** busy at least once since its turn started: idle after that means its turn ended */
  wasBusy?: boolean
  /** when its current turn started (Start, or Send back) */
  turnAt?: number
  /** wanted its own worktree (used when it starts, if the folder is a git repo) */
  isolate?: boolean
  /** HEAD when it started, for the review diff (absent outside a git repo) */
  baseCommit?: string
  /** its own git worktree while it's open (its agent works there), and the branch that keeps its work */
  worktree?: string
  branch?: string
  /** tokens its session used, by model id (kept after the session ends) */
  usage?: Record<string, TokenCounts>
  /** files it edited, newest first */
  files?: string[]
  /** why it moved to Review ("Finished", "Its tab ended", "Pointsman restarted") */
  note?: string
  /** the autopilot that filed it */
  autopilot?: string
}

/** What you fill in to file a card. */
export interface NewCard {
  title?: string
  task: string
  cwd: string
  /** work in its own git worktree and branch (git folders only) */
  isolate?: boolean
  model?: ModelAlias
  effort?: Effort
}

export type Cadence = 'daily' | 'weekdays' | 'weekly'
export const CADENCES: readonly Cadence[] = ['daily', 'weekdays', 'weekly']

/** A card filed and started on a schedule, while Pointsman is open. */
export interface Autopilot {
  id: string
  title: string
  task: string
  cwd: string
  project: string
  model?: ModelAlias
  effort?: Effort
  cadence: Cadence
  /** local time, "HH:MM" */
  at: string
  /** weekly only: 0 = Sunday … 6 = Saturday */
  day?: number
  enabled: boolean
  createdAt: number
  /** when it was last turned back on (a slot missed while off doesn't fire) */
  enabledAt?: number
  lastRunAt?: number
}

export type NewAutopilot = Omit<
  Autopilot,
  'id' | 'project' | 'createdAt' | 'lastRunAt' | 'enabled' | 'enabledAt'
>

/** What git says changed since a card started. */
export interface CardDiff {
  /** `git diff --stat` against the start commit */
  stat: string
  /** new files git doesn't track yet */
  untracked: string[]
  /** the patch, cut at a size limit */
  patch: string
  truncated: boolean
}
