'use strict';
const {app,BrowserWindow,ipcMain,shell,dialog,session}=require('electron');
const path=require('path'), fs=require('fs');
const {spawn}=require('child_process');
const ROOT=__dirname, profile=path.join(process.env.LOCALAPPDATA||app.getPath('appData'),'KangyouBCI','Standalone');
const dataDir=path.join(profile,'Data'),cfgFile=path.join(profile,'platform.json');
for(const name of ['Browser','Data'])fs.mkdirSync(path.join(profile,name),{recursive:true});
app.setPath('userData',path.join(profile,'Browser'));
app.setName('康游智创 · 单机版');
app.setAppUserModelId('KangyouBCI.Standalone');
app.commandLine.appendSwitch('disable-background-networking');
let win;
function platformPath(){
  try{return JSON.parse(fs.readFileSync(cfgFile,'utf8')).platformExe||''}catch{return ''}
}
function validExe(p){return typeof p==='string'&&path.isAbsolute(p)&&!p.startsWith('\\\\')&&p.toLowerCase().endsWith('.exe')&&fs.existsSync(p)}
function trusted(e){return win&&!win.isDestroyed()&&e.sender===win.webContents&&e.senderFrame===e.sender.mainFrame&&e.senderFrame.url===trustedPage}
ipcMain.handle('get-desktop-info',e=>{
 if(!trusted(e))return {};
 const p=platformPath();
 return {configPlatformExe:p,platformReady:validExe(p),dataDir};
});
ipcMain.handle('save-config',(e,patch)=>{
 if(!trusted(e))return {ok:false};
 const p=String(patch?.platformExe||'').trim();
 if(p&&!validExe(p))return {ok:false,message:'请浏览选择本机的 HybridBCI 可执行文件。'};
 fs.writeFileSync(cfgFile,JSON.stringify({platformExe:p}),'utf8');
 return {ok:true};
});
ipcMain.handle('pick-exe',async e=>{
 if(!trusted(e))return null;
 const r=await dialog.showOpenDialog(win,{title:'选择 HybridBCI 主程序',properties:['openFile'],filters:[{name:'Windows 应用程序',extensions:['exe']}]});
 return r.canceled?null:r.filePaths[0];
});
ipcMain.handle('launch-game',async e=>{
 const p=platformPath();
 if(!trusted(e)||!validExe(p))return {ok:false,message:'请在设置中选择已安装的 HybridBCI 主程序。'};
 const error=await shell.openPath(p);
 return {ok:!error,message:error||'请在 HybridBCI 内确认头环连接。'};
});
ipcMain.handle('open-game-folder',e=>trusted(e)?shell.openPath(dataDir):'');
ipcMain.handle('agent-chat',()=>({ok:false}));
ipcMain.on('win-minimize',()=>win?.minimize());
ipcMain.on('win-maximize',()=>win?.isMaximized()?win.unmaximize():win?.maximize());
ipcMain.on('win-close',()=>win?.close());
ipcMain.handle('get-window-state',()=>!!win?.isMaximized());
function createWindow(){
 win=new BrowserWindow({width:1360,height:860,minWidth:1080,minHeight:700,frame:false,show:false,
  title:'康游智创 · 单机版',icon:path.join(ROOT,'icon.ico'),backgroundColor:'#eef2f7',
  webPreferences:{preload:path.join(ROOT,'preload.js'),contextIsolation:true,sandbox:true,nodeIntegration:false}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',e=>e.preventDefault());
 session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_,cb)=>cb({cancel:true}));
 win.on('maximize',()=>win.webContents.send('window-state',true));
 win.on('unmaximize',()=>win.webContents.send('window-state',false));
 let closing=false;
 win.on('close',async e=>{
    if(!worker||closing)return;
    e.preventDefault();
    const resp=await ask('busy',{});
    if(resp.ok&&resp.data.active){
      dialog.showMessageBox(win,{type:'info',message:'请先退出正在运行的游戏，再关闭单机版。',buttons:['知道了']});
    }else{closing=true;win.close()}
 });
 win.once('ready-to-show',()=>{win.show();win.maximize()});
 win.loadFile(path.join(ROOT,'app','index.html'));
}
if(!app.requestSingleInstanceLock())app.quit();
else{
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
 app.whenReady().then(createWindow);
}
app.on('window-all-closed',()=>app.quit());
// Only the packaged local page has access to the private SQLite worker.
const {createInterface} = require('readline');
const {pathToFileURL} = require('url');
const trustedPage = pathToFileURL(path.join(__dirname,'app','index.html')).href;
let worker, requestNo = 0;
const calls = new Map();
const unavailable = {ok:false,message:'本地服务暂不可用。请关闭其他单机版窗口后重试，或检查安装文件。'};
function startWorker() {
  const root = path.resolve(__dirname,'../../runtime');
  const child = spawn(path.join(root,'python.exe'), ['-I','-B','-X','utf8','-u',path.join(root,'service.py'),dataDir], {
    cwd:root, windowsHide:true, stdio:['pipe','pipe','ignore']
  });
  worker = child;
  const finish = () => {
    if (worker !== child) return;
    worker = null;
    for (const done of calls.values()) done(unavailable);
    calls.clear();
  };
  child.once('error',finish);
  child.once('close',finish);
  child.stdin.on('error',finish);
  createInterface({input:child.stdout}).on('line',line=>{
    try {
      const resp=JSON.parse(line);
      const done=calls.get(resp.id);
      if(done) done(resp);
    } catch (_) { /* never log submitted credentials */ }
  });
}
ipcMain.handle('rehab', (event,op,data)=>{
  if (!win || !trusted(event) ||
      !['register','exists','login','logout','history','review','launch','after','care'].includes(op)) return unavailable;
  return ask(op,data);
});
function ask(op,data){
  if (!worker) startWorker();
  return new Promise(resolve=>{
    const id=++requestNo;
    const timeout=setTimeout(()=>{calls.delete(id);resolve(unavailable)},18000);
    calls.set(id,reply=>{clearTimeout(timeout);calls.delete(id);resolve(reply)});
    worker.stdin.write(JSON.stringify({id,op,data})+'\n');
  });
}
app.on('before-quit',()=>{ if (worker) worker.stdin.end(); });
