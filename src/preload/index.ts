import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { PointsmanApi } from '../shared/api'
import type { PtyInfo, RadarSnapshot, UiCommand } from '../shared/types'

// The renderer gets this API and nothing else: no fs, no shell, no Node.

/** Subscribe to a main → renderer channel; returns the unsubscribe function. */
function on<A extends unknown[]>(channel: string, cb: (...args: A) => void): () => void {
  const listener = (_: IpcRendererEvent, ...args: unknown[]): void => cb(...(args as A))
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: PointsmanApi = {
  radar: {
    onSnapshot: (cb) => on<[RadarSnapshot]>('radar:snapshot', cb)
  },
  sessions: {
    focus: (sessionId) => ipcRenderer.invoke('sessions:focus', sessionId),
    send: (sessionId, text) => ipcRenderer.invoke('sessions:send', sessionId, text),
    end: (sessionId) => ipcRenderer.invoke('sessions:end', sessionId)
  },
  teams: {
    create: (cwd, mission, start, battalion) =>
      ipcRenderer.invoke('teams:create', cwd, mission, start, battalion),
    addSoldier: (teamId, task) => ipcRenderer.invoke('teams:addSoldier', teamId, task),
    setMode: (teamId, mode) => ipcRenderer.invoke('teams:setMode', teamId, mode),
    approve: (teamId, messageId) => ipcRenderer.invoke('teams:approve', teamId, messageId),
    dismiss: (teamId, messageId) => ipcRenderer.invoke('teams:dismiss', teamId, messageId),
    stop: (teamId) => ipcRenderer.invoke('teams:stop', teamId)
  },
  board: {
    add: (card, start) => ipcRenderer.invoke('board:add', card, start),
    start: (id) => ipcRenderer.invoke('board:start', id),
    accept: (id) => ipcRenderer.invoke('board:accept', id),
    sendBack: (id, note) => ipcRenderer.invoke('board:sendBack', id, note),
    stop: (id) => ipcRenderer.invoke('board:stop', id),
    remove: (id) => ipcRenderer.invoke('board:remove', id),
    diff: (id) => ipcRenderer.invoke('board:diff', id)
  },
  autopilots: {
    add: (a) => ipcRenderer.invoke('autopilots:add', a),
    setEnabled: (id, enabled) => ipcRenderer.invoke('autopilots:setEnabled', id, enabled),
    remove: (id) => ipcRenderer.invoke('autopilots:remove', id),
    runNow: (id) => ipcRenderer.invoke('autopilots:runNow', id)
  },
  log: {
    get: (sessionId) => ipcRenderer.invoke('log:get', sessionId)
  },
  commander: {
    dismiss: (id) => ipcRenderer.invoke('commander:dismiss', id)
  },
  recent: {
    list: () => ipcRenderer.invoke('recent:list')
  },
  ui: {
    onCommand: (cb) => on<[UiCommand]>('ui:command', cb)
  },
  ports: {
    list: () => ipcRenderer.invoke('ports:list'),
    stop: (pid) => ipcRenderer.invoke('ports:stop', pid)
  },
  discover: {
    trending: (topic, days, filter) => ipcRenderer.invoke('discover:trending', topic, days, filter),
    webSearch: (query) => ipcRenderer.invoke('discover:webSearch', query)
  },
  journey: {
    get: (sessionId) => ipcRenderer.invoke('journey:get', sessionId)
  },
  plans: {
    get: () => ipcRenderer.invoke('plans:get')
  },
  toolbox: {
    inventory: () => ipcRenderer.invoke('toolbox:inventory'),
    rescan: () => ipcRenderer.invoke('toolbox:rescan'),
    search: (kind, query, filter) => ipcRenderer.invoke('toolbox:search', kind, query, filter),
    installCommand: (kind, fullName) => ipcRenderer.invoke('toolbox:installCommand', kind, fullName)
  },
  pty: {
    create: (req) => ipcRenderer.invoke('pty:create', req),
    write: (id, data) => ipcRenderer.send('pty:write', id, data),
    resize: (id, cols, rows) => ipcRenderer.send('pty:resize', id, cols, rows),
    kill: (id) => ipcRenderer.send('pty:kill', id),
    list: () => ipcRenderer.invoke('pty:list'),
    onData: (cb) => on<[string, string]>('pty:data', cb),
    onExit: (cb) => on<[string, number]>('pty:exit', cb),
    onCreated: (cb) => on<[PtyInfo]>('pty:created', cb)
  },
  system: {
    openPath: (path) => ipcRenderer.invoke('system:openPath', path),
    pickFolder: () => ipcRenderer.invoke('system:pickFolder'),
    isDemo: process.argv.includes('--pointsman-demo=1')
  }
}

contextBridge.exposeInMainWorld('pointsman', api)
