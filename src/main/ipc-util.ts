// Small helpers every IPC file uses.

import { BrowserWindow, dialog } from 'electron'

export /** Log with context, then rethrow so the renderer's promise rejects. */
function logged<A extends unknown[], R>(name: string, fn: (...args: A) => Promise<R> | R) {
  return async (_e: unknown, ...args: A): Promise<R> => {
    try {
      return await fn(...args)
    } catch (err) {
      console.error(`pointsman: ${name} failed:`, err)
      throw err
    }
  }
}

export /** A native "are you sure" sheet; true only when the user picks the action. */
async function confirm(
  getWindow: () => BrowserWindow | null,
  message: string,
  detail: string,
  action: string
): Promise<boolean> {
  const options = {
    type: 'warning' as const,
    message,
    detail,
    buttons: [action, 'Cancel'],
    defaultId: 1,
    cancelId: 1
  }
  const win = getWindow()
  const { response } = win
    ? await dialog.showMessageBox(win, options)
    : await dialog.showMessageBox(options)
  return response === 0
}
