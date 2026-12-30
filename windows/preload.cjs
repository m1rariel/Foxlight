const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('toggleFullscreen', () => ipcRenderer.send('fullscreen'));
contextBridge.exposeInMainWorld('foxNet', (op,id=0,data='') => ipcRenderer.sendSync('fox-net',op,id,data));
contextBridge.exposeInMainWorld('foxDiagnostics',{
  info: () => ipcRenderer.sendSync('fox-diagnostics-info'),
  transport: (op,kind,body='') => ipcRenderer.sendSync('fox-diagnostics',op,kind,body)
});
const storage = {};
for (const name of ['probe','getItem','setItem','slots','createSlot','replaceWorld','replaceDiagnostics','importLegacy']) {
  storage[name] = (...args) => {
    const reply = ipcRenderer.sendSync('store',name,args);
    if (!reply?.ok) throw Error('Save unavailable');
    return reply.value;
  };
}
contextBridge.exposeInMainWorld('storage',storage);
