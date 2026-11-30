import {
  app,
  shell,
  BrowserWindow,
  Menu,
  dialog,
  Notification,
  Tray,
  nativeImage,
  nativeTheme,
  type MenuItemConstructorOptions
} from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { lightsOf, newAlerts } from './alerts'
import {
  commanderDir,
  markCommander,
  readProposals,
  setCommanderDir,
  writeSituation
} from './commander'
import { listBattalions, tickTeams } from './teams'
import { listAutopilots, listCards, tickBoard } from './board'
import { DEMO_AUTOPILOTS, DEMO_CARDS } from './demo-board'
import { demoPlans, demoSnapshot, isDemo } from './demo'
import { DEMO_BATTALIONS, DEMO_PROPOSALS, DEMO_TEAMS } from './demo-live'
import { getPlans } from './history'
import { registerIpc } from './ipc'
import { focusSession } from './focus'
import { killAllPtys, listPtys, ptyForPids } from './pty'
import { trayEntries, trayKey } from './trayMenu'
import { takeSnapshot } from './sources'
import { inventory } from './toolbox'
import type { Light, RadarSnapshot, UiCommand } from '../shared/types'

// ponytail: poll every 2 s; switch to the agent's hooks when live push matters
const POLL_MS = 2000
const APP_ID = 'com.ftprince.pointsman'
const APP_NAME = 'Pointsman'

let win: BrowserWindow | null = null
let tray: Tray | null = null
let lastSnap: RadarSnapshot | null = null
let lastLights: Map<string, Light> | null = null

function createWindow(): void {
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: APP_NAME,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1a1917' : '#e9e6e0',
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 18, y: 18 } }
      : {}),
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      additionalArguments: isDemo ? ['--pointsman-demo=1'] : []
    }
  })

  win.on('ready-to-show', () => win?.show())
  win.on('closed', () => (win = null))
  win.webContents.on('did-finish-load', tick)

  // a dropped file or link must never replace the app (a remote page would get the preload API)
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.setWindowOpenHandler(({ url }) => {
    // web links, and the Ports view's "Open" (a dev server on this Mac)
    if (url.startsWith('https://') || /^http:\/\/localhost:\d{1,5}\/?$/.test(url))
      void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

const TRAY_ICON_PX = 18

let trayShown = ''

function showWindow(): void {
  if (win) win.show()
  else createWindow()
}

/** Ask the window to do something (from the menu-bar menu). */
function command(cmd: UiCommand): void {
  showWindow()
  win?.webContents.send('ui:command', cmd)
}

/** Jump to an agent from the menu: its dock tab, its Terminal/iTerm tab, or its app. */
async function jumpTo(sessionId: string): Promise<void> {
  const session = lastSnap?.sessions.find((s) => s.sessionId === sessionId)
  if (!session) return showWindow()
  try {
    const { ptyId } = isDemo ? { ptyId: undefined } : await focusSession(session.pid, ptyForPids)
    if (ptyId) command({ kind: 'showTab', ptyId })
  } catch (err) {
    console.error('pointsman: jump from the menu bar failed:', err)
    showWindow()
  }
}

function trayMenu(snap: RadarSnapshot): Menu {
  const items: MenuItemConstructorOptions[] = trayEntries(snap.sessions).map((e) =>
    e.kind === 'separator'
      ? { type: 'separator' }
      : e.kind === 'header'
        ? { label: e.label, enabled: false }
        : { label: e.label, click: () => void jumpTo(e.sessionId) }
  )
  return Menu.buildFromTemplate([
    ...items,
    { type: 'separator' },
    { label: 'Open Pointsman', click: showWindow },
    { label: 'New agent…', click: () => command({ kind: 'newAgent' }) },
    { label: 'Ports', click: () => command({ kind: 'view', view: 'ports' }) },
    { type: 'separator' },
    { label: 'Quit Pointsman', role: 'quit' }
  ])
}

/** Menu bar: the app icon, how many agents need you, and a menu to jump to them. */
function updateTray(snap: RadarSnapshot): void {
  if (!tray) tray = new Tray(nativeImage.createFromPath(icon).resize({ width: TRAY_ICON_PX }))
  const needYou = snap.sessions.filter((s) => s.light === 'stuck' || s.light === 'waiting').length
  tray.setTitle(needYou ? ` ${needYou}` : '')
  tray.setToolTip(
    needYou ? `${APP_NAME}: ${needYou} need you` : `${APP_NAME}: ${snap.sessions.length} agents`
  )
  const key = trayKey(snap.sessions)
  if (key !== trayShown) {
    trayShown = key
    tray.setContextMenu(trayMenu(snap))
  }
}

/** A notification when an agent starts needing you, unless you're already looking at Pointsman. */
function notify(snap: RadarSnapshot): void {
  const alerts = newAlerts(lastLights, snap.sessions)
  lastLights = lightsOf(snap.sessions)
  if (!Notification.isSupported() || win?.isFocused()) return
  for (const a of alerts) {
    const n = new Notification({ title: a.title, body: a.body })
    n.on('click', () => void jumpTo(a.sessionId))
    n.show()
  }
}

/** The situation report is rewritten every few ticks (task lists read whole transcripts). */
const SITUATION_EVERY_TICKS = 5
let ticks = 0

/** Keep the commander's picture fresh; a failure here never stops the radar. */
async function brief(snap: RadarSnapshot): Promise<void> {
  if (ticks++ % SITUATION_EVERY_TICKS !== 0) return
  try {
    await writeSituation(snap, isDemo ? demoPlans() : await getPlans())
  } catch (err) {
    console.error('pointsman: situation report failed:', err)
  }
}

let ticking = false

async function tick(): Promise<void> {
  // a slow tick must not finish after a newer one and roll the picture back
  if (ticking) return
  ticking = true
  try {
    const taken = isDemo ? demoSnapshot(Date.now(), listPtys()) : await takeSnapshot()
    const raw = { ...taken, sessions: markCommander(taken.sessions, commanderDir()) }
    const proposals = isDemo ? DEMO_PROPOSALS(raw.at) : await readProposals(raw).catch(() => [])
    const teams = await tickTeams().catch((err: unknown) => {
      console.error('pointsman: teams tick failed:', err)
      return []
    })
    await tickBoard().catch((err: unknown) => console.error('pointsman: board tick failed:', err))
    const shownTeams = isDemo && teams.length === 0 ? DEMO_TEAMS(raw.at) : teams
    const snap = {
      ...raw,
      proposals,
      teams: shownTeams,
      battalions: isDemo && teams.length === 0 ? DEMO_BATTALIONS : listBattalions(),
      // demo: made-up cards until you file your own (in the demo's own data folder)
      cards: isDemo && listCards().length === 0 ? DEMO_CARDS(raw.at) : listCards(),
      autopilots:
        isDemo && listAutopilots().length === 0 ? DEMO_AUTOPILOTS(raw.at) : listAutopilots()
    }
    void brief(snap)
    lastSnap = snap
    updateTray(snap)
    notify(snap)
    if (win && !win.isDestroyed()) win.webContents.send('radar:snapshot', snap)
  } catch (err) {
    console.error('pointsman: radar tick failed:', err)
  } finally {
    ticking = false
  }
}

// demo mode keeps its own data folder, so its made-up situation report never reaches a real commander
if (isDemo) app.setPath('userData', `${app.getPath('userData')}-demo`)

app.whenReady().then(() => {
  electronApp.setAppUserModelId(APP_ID)
  setCommanderDir(app.getPath('userData'))
  app.on('browser-window-created', (_, w) => optimizer.watchWindowShortcuts(w))

  registerIpc(
    () => win,
    () => lastSnap
  )
  createWindow()
  setInterval(tick, POLL_MS)
  if (!isDemo) void inventory() // warm the toolbox cache in the background

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

let quitConfirmed = false
// quitting ends every agent in the dock: ask first, like End does
app.on('before-quit', (e) => {
  const agents = listPtys().filter((p) => p.kind !== 'shell').length
  if (quitConfirmed || agents === 0 || isDemo) return killAllPtys()
  e.preventDefault()
  const options = {
    type: 'warning' as const,
    message: `Quit and end ${agents} agent${agents > 1 ? 's' : ''} in the dock?`,
    detail: 'Their work so far is saved; each can be resumed later.',
    buttons: ['Quit', 'Cancel'],
    defaultId: 1,
    cancelId: 1
  }
  void (win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options)).then(
    ({ response }) => {
      if (response !== 0) return
      quitConfirmed = true
      app.quit()
    }
  )
})

// Keep running in the menu bar when the window closes (macOS); quit elsewhere.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
