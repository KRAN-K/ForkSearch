const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('forkNative', { post: (url, body) => ipcRenderer.invoke('gh-post', url, body) });
