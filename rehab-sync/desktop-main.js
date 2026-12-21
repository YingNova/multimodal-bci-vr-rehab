// Only the packaged local page has access to the private MySQL worker.
const {createInterface} = require('readline');
const {pathToFileURL} = require('url');
const trustedPage = pathToFileURL(path.join(__dirname,'app','index.html')).href;
let worker, requestNo = 0;
const calls = new Map();
const unavailable = {ok:false,message:'本机同步服务未连接，请检查 Python 和数据库设置后重试。'};
function startWorker() {
  const root = path.resolve(__dirname,'../../..');
  const child = spawn(PYTHON_EXE, ['-X','utf8','-u',path.join(root,'service.py')], {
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
  if (!win || event.sender!==win.webContents || event.senderFrame.url!==trustedPage ||
      !['register','exists','login','logout','history','review','launch','after'].includes(op)) return unavailable;
  if (!worker) startWorker();
  return new Promise(resolve=>{
    const id=++requestNo;
    const timeout=setTimeout(()=>{calls.delete(id);resolve(unavailable)},18000);
    calls.set(id,reply=>{clearTimeout(timeout);calls.delete(id);resolve(reply)});
    worker.stdin.write(JSON.stringify({id,op,data})+'\n');
  });
});
app.on('before-quit',()=>{ if (worker) worker.stdin.end(); });
