// The one contract between the main process (backend) and the renderer (screens).
// Exposed by src/preload/index.ts as `window.pointsman`.

import type {
  AgentPlan,
  FocusResult,
  TrendingTopic,
  Inventory,
  Journey,
  PtyInfo,
  PtyRequest,
  RadarSnapshot,
  RepoHit,
  SearchKind
} from './types'

export interface PointsmanApi {
  radar: {
    /** pushed every ~2 s; returns an unsubscribe function */
    onSnapshot(cb: (snap: RadarSnapshot) => void): () => void
  }
  sessions: {
    /** bring a live session forward: its dock tab (returned), its Terminal/iTerm tab, or its app; macOS */
    focus(sessionId: string): Promise<FocusResult>
  }
  discover: {
    /** repos created in the last `days` days on a topic, most stars first, via `gh`; rejects when gh fails */
    trending(topic: TrendingTopic, days: number): Promise<RepoHit[]>
    /** open a Google search for `query` in the default browser */
    webSearch(query: string): Promise<void>
  }
  journey: {
    /** whole-transcript journey for one live session; null if its transcript can't be found */
    get(sessionId: string): Promise<Journey | null>
  }
  plans: {
    /** each live session's own task list (TaskCreate/TaskUpdate/TodoWrite) */
    get(): Promise<AgentPlan[]>
  }
  toolbox: {
    /** cached inventory (skills, plugins, MCP, missing tools); scans on first call */
    inventory(): Promise<Inventory>
    /** force a fresh scan of the history */
    rescan(): Promise<Inventory>
    /** GitHub repo search via the `gh` CLI; [] when gh is missing or offline */
    search(kind: SearchKind, query: string): Promise<RepoHit[]>
    /** shell command that installs a search hit; throws on an invalid repo name */
    installCommand(kind: SearchKind, fullName: string): Promise<string>
  }
  pty: {
    create(req: PtyRequest): Promise<PtyInfo>
    write(id: string, data: string): void
    resize(id: string, cols: number, rows: number): void
    kill(id: string): void
    list(): Promise<PtyInfo[]>
    onData(cb: (id: string, data: string) => void): () => void
    onExit(cb: (id: string, exitCode: number) => void): () => void
  }
  system: {
    /** reveal a folder in Finder / Explorer */
    openPath(path: string): Promise<void>
    /** native folder picker; null when cancelled */
    pickFolder(): Promise<string | null>
    /** true when running with POINTSMAN_DEMO=1 (fixture data, for screenshots) */
    isDemo: boolean
  }
}
