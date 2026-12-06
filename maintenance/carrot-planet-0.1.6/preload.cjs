'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('carrot', {
  state(callback) {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('carrot:state', listener);
    return () => ipcRenderer.removeListener('carrot:state', listener);
  },
  getState: () => ipcRenderer.invoke('carrot:state:get'),
  connect: name => ipcRenderer.invoke('carrot:connect',name),
  disconnect: () => ipcRenderer.invoke('carrot:disconnect'),
  close: () => ipcRenderer.invoke('carrot:close'),
  icon: id => ipcRenderer.invoke('carrot:icon', id),
  save: value => ipcRenderer.invoke('carrot:save', value),
  test: value => ipcRenderer.invoke('carrot:test', value)
});
