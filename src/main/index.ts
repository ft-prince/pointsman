import { app, shell, BrowserWindow, Notification, Tray, nativeImage, nativeTheme } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { lightsOf, newAlerts } from './alerts'
import { demoSnapshot, isDemo } from './demo'
import { registerIpc } from './ipc'
import { killAllPtys, listPtys } from './pty'
import { takeSnapshot } from './sources'
import { inventory } from './toolbox'
import type { Light, RadarSnapshot } from '../shared/types'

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

/** Menu bar: the app icon plus how many agents need you; click to open the window. */
function updateTray(snap: RadarSnapshot): void {
  if (!tray) {
    tray = new Tray(nativeImage.createFromPath(icon).resize({ width: TRAY_ICON_PX }))
    tray.on('click', () => (win ? win.show() : createWindow()))
  }
  const needYou = snap.sessions.filter((s) => s.light === 'stuck' || s.light === 'waiting').length
  tray.setTitle(needYou ? ` ${needYou}` : '')
  tray.setToolTip(
    needYou ? `${APP_NAME}: ${needYou} need you` : `${APP_NAME}: ${snap.sessions.length} agents`
  )
}

/** A notification when an agent starts needing you, unless you're already looking at Pointsman. */
function notify(snap: RadarSnapshot): void {
  const alerts = newAlerts(lastLights, snap.sessions)
  lastLights = lightsOf(snap.sessions)
  if (!Notification.isSupported() || win?.isFocused()) return
  for (const a of alerts) {
    const n = new Notification({ title: a.title, body: a.body })
    n.on('click', () => (win ? win.show() : createWindow()))
    n.show()
  }
}

async function tick(): Promise<void> {
  try {
    const snap = isDemo ? demoSnapshot(Date.now(), listPtys()) : await takeSnapshot()
    lastSnap = snap
    updateTray(snap)
    notify(snap)
    if (win && !win.isDestroyed()) win.webContents.send('radar:snapshot', snap)
  } catch (err) {
    console.error('pointsman: radar tick failed:', err)
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId(APP_ID)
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

app.on('before-quit', killAllPtys)

// Keep running in the menu bar when the window closes (macOS); quit elsewhere.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
