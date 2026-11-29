// Shapes shared by the main process (which reads the agent's local files) and the renderer.

export type Light = 'working' | 'waiting' | 'stuck' | 'idle'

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

export interface RadarSnapshot {
  at: number
  sessions: SessionView[]
  collisions: FileCollision[]
  sharedFolders: SharedFolder[]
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

export interface PtyRequest {
  /** folder to start in; defaults to home. Must be an existing directory. */
  cwd?: string
  /** typed into the shell after it starts (e.g. a suggested install command) */
  command?: string
  /** press Enter after typing `command`; false = you review it and press Enter yourself */
  run?: boolean
  /** start the coding agent in this shell, optionally with a first task (main quotes it safely) */
  agent?: { task?: string }
  title?: string
}

export interface PtyInfo {
  id: string
  title: string
  cwd: string
}
