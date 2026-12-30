const {app, BrowserWindow, ipcMain, Menu, dialog} = require('electron');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
app.setName('Foxlight');
app.setPath('userData', path.join(app.getPath('appData'), 'Foxlight'));
if (!app.requestSingleInstanceLock()) app.quit();
else {
  let win;
  const foxNet = require('./net.cjs').createTransport();
  const {endpoint,version} = require('./package.json');
  app.on('before-quit', () => foxNet('stop'));
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    win = new BrowserWindow({
      width: 1152, height: 648, useContentSize: true, minWidth: 640, minHeight: 420,
      title: 'Foxlight', backgroundColor: '#171329',
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false,
        preload: path.join(__dirname, 'preload.cjs') }
    });
    win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
    win.webContents.on('will-navigate', event => event.preventDefault());
    const gameURL = pathToFileURL(path.join(__dirname,'index.html')).href;
    const saves = require('./store.cjs')(path.join(app.getPath('userData'),'Saves'));
    const diagnostics = require('./diagnostics.cjs').createDiagnosticsTransport(endpoint,saves);
    const fromGame = event => event.sender === win.webContents &&
      event.senderFrame === win.webContents.mainFrame && event.senderFrame?.url === gameURL;
    ipcMain.on('fox-diagnostics-info', event => {
      const osVersion = require('node:os').release().match(/^\d+(?:\.\d+){0,3}$/)?.[0] ?? '0';
      event.returnValue = fromGame(event) ? {endpoint,version,osVersion} : null;
    });
    ipcMain.on('fox-diagnostics', (event,op,kind,body) => {
      event.returnValue = fromGame(event) ? diagnostics(op,kind,body) : 'failed';
    });
    ipcMain.on('fullscreen', event => {
      if (event.sender === win.webContents) win.setFullScreen(!win.isFullScreen());
    });
    ipcMain.on('fox-net', (event,op,id,data) => {
      if (event.sender !== win.webContents) { event.returnValue = '0'; return; }
      const result = foxNet(op,id,data);
      event.returnValue = result;
      if (result === '1' && (op === 'host' || op === 'join' || op === 'stop'))
        win.webContents.setBackgroundThrottling(op === 'stop');
    });
    ipcMain.on('store',(event,name,args)=>{
      try {
        if (!fromGame(event) || typeof name !== 'string' || !Object.hasOwn(saves,name) || !Array.isArray(args)) throw Error();
        event.returnValue = {ok:true,value:saves[name](...args)};
      } catch { event.returnValue = {ok:false}; }
    });
    win.webContents.on('will-prevent-unload', event=>{
      if (dialog.showMessageBoxSync(win,{
        type:'warning', message:'Не удалось сохранить мир. Выйти без сохранения?',
        buttons:['Вернуться в игру','Выйти без сохранения'], defaultId:0, cancelId:0
      })===1) event.preventDefault();
    });
    win.loadFile(path.join(__dirname, 'index.html'));
  });
}
