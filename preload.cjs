const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('mallee', {
  run: (text, id) => ipcRenderer.invoke('turn', text, id),
  stop: () => ipcRenderer.invoke('stop'),
})
