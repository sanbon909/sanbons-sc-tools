const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('wiki', {
  get: (endpoint) => ipcRenderer.invoke('wiki:get', endpoint)
});

contextBridge.exposeInMainWorld('appCache', {
  get: (name) => ipcRenderer.invoke('cache:get', name),
  set: (name, text) => ipcRenderer.invoke('cache:set', name, text)
});
