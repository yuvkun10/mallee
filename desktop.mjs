import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'node:path'
import { createRunner } from './runner.mjs'
app.whenReady().then(async () => {
  const runner = createRunner(app.getPath('userData'))
  const window = new BrowserWindow({
    width: 1260,
    height: 820,
    minWidth: 680,
    minHeight: 530,
    backgroundColor: '#faf9f6',
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (e) => e.preventDefault())
  ipcMain.handle('turn', async (e, text, session) => {
    if (e.senderFrame !== window.webContents.mainFrame) return
    const decision = await dialog.showMessageBox(window, {
      type: 'question',
      buttons: ['Cancel', 'Send to Harness'],
      defaultId: 0,
      cancelId: 0,
      message: 'Run this turn in DeepSeek Harness?',
      detail:
        'Your configured provider will receive this message and any attachment. Model charges may apply. Harness can use its configured tools. Approval requests will be denied.',
    })
    if (!decision.response) return { error: 'Cancelled before sending.' }
    try {
      return await runner.run(text, session)
    } catch {
      return {
        error:
          'Harness could not finish. Check the local SDK setup and provider. Slash commands are disabled.',
      }
    }
  })
  ipcMain.handle('stop', () => runner.stop())
  app.on('window-all-closed', async () => {
    await runner.stop()
    app.quit()
  })
  await window.loadFile(join(import.meta.dirname, 'web/index.html'))
})
