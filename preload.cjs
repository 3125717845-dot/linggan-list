const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  init: localCopy => ipcRenderer.invoke('workspace:init', localCopy),
  ensureTodayReview: () => ipcRenderer.invoke('workspace:ensure-review'),
  apply: action => ipcRenderer.invoke('workspace:apply', action),
  subscribe: onChange => { ipcRenderer.on('workspace:changed', (_event, state) => onChange(state)); },
  exportBackup: () => ipcRenderer.invoke('workspace:export'),
  importBackup: () => ipcRenderer.invoke('workspace:import'),
  openPlan: () => ipcRenderer.invoke('window:open-plan'),
  togglePin: () => ipcRenderer.invoke('window:toggle-pin'),
  onPinChanged: callback => ipcRenderer.on('window:pin-changed', (_event, pinned) => callback(pinned)),
  openMain: () => ipcRenderer.invoke('window:open-main'),
});
