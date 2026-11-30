// The one contract between the main process (backend) and the renderer (screens).
// Exposed by src/preload/index.ts as `window.pointsman`.

import type {
  AgentPlan,
  Card,
  CardDiff,
  FeedItem,
  NewAutopilot,
  NewCard,
  Autopilot,
  FocusResult,
  PortInfo,
  RecentSession,
  UiCommand,
  SendResult,
  ModelAlias,
  Effort,
  RepoFilter,
  Battalion,
  Team,
  TeamMode,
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
    /**
     * type `text` into the agent and press Enter: dock tabs, Terminal and iTerm only, and only while the agent is
     * the foreground program there (so it can never land at a shell prompt). Rejects with a plain reason otherwise.
     */
    send(sessionId: string, text: string): Promise<SendResult>
    /** end an agent (terminal or dock; not the desktop app) after a native confirmation; resumable later */
    end(sessionId: string): Promise<{ ended: boolean }>
  }
  teams: {
    /** start a team: a lieutenant agent in `cwd` with this mission (its soldiers come later) */
    create(
      cwd: string,
      mission: string,
      start?: { model?: ModelAlias; effort?: Effort },
      battalion?: Battalion
    ): Promise<Team>
    /** add a soldier under the team's lieutenant (max 4 per team) */
    addSoldier(teamId: string, task?: string): Promise<void>
    setMode(teamId: string, mode: TeamMode): Promise<void>
    /** ask mode: deliver (or for a spawn request, start) a waiting message */
    approve(teamId: string, messageId: string): Promise<void>
    dismiss(teamId: string, messageId: string): Promise<void>
    /** end every agent in the team (asks natively first) */
    stop(teamId: string): Promise<{ stopped: boolean }>
  }
  board: {
    /** file a card in Todo, or start its agent right away */
    add(card: NewCard, start: boolean): Promise<Card>
    /** start a Todo card's agent in a dock tab */
    start(id: string): Promise<void>
    /** Review → Done */
    accept(id: string): Promise<void>
    /** Review → Running: type your note into its agent (or resume it if its tab ended) */
    sendBack(id: string, note: string): Promise<void>
    /** end a running card's agent; it moves to Review */
    stop(id: string): Promise<void>
    /** drop a card that isn't running */
    remove(id: string): Promise<void>
    /** what changed in its folder since it started (git) */
    diff(id: string): Promise<CardDiff | null>
  }
  autopilots: {
    add(a: NewAutopilot): Promise<Autopilot>
    setEnabled(id: string, enabled: boolean): Promise<void>
    remove(id: string): Promise<void>
    /** file and start its card now */
    runNow(id: string): Promise<void>
  }
  log: {
    /** every step of a session's transcript (running or ended), oldest first, at most the last 2000 */
    get(sessionId: string): Promise<FeedItem[]>
  }
  commander: {
    /** drop a proposal (after it was sent, or when the user dismisses it) */
    dismiss(id: string): Promise<void>
  }
  recent: {
    /** sessions from the last 7 days that aren't running now, newest first (at most 30) */
    list(): Promise<RecentSession[]>
  }
  ui: {
    /** commands from the menu-bar menu; returns an unsubscribe function */
    onCommand(cb: (cmd: UiCommand) => void): () => void
  }
  ports: {
    /** TCP ports listening on this Mac (your own processes), with the program, folder and agent behind each */
    list(): Promise<PortInfo[]>
    /** stop the program on a listed port after a native confirmation */
    stop(pid: number): Promise<{ stopped: boolean }>
  }
  discover: {
    /** repos on a topic created in the last `days` days (0 = any time), ordered by `filter`, via `gh`; rejects when gh fails */
    trending(topic: TrendingTopic, days: number, filter?: RepoFilter): Promise<RepoHit[]>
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
    search(kind: SearchKind, query: string, filter?: RepoFilter): Promise<RepoHit[]>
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
    /** tabs started by main (team agents), so the dock can show them */
    onCreated(cb: (info: PtyInfo) => void): () => void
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
