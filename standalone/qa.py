"""Run a disposable copy of our own desktop build, with a synthetic profile and no system Python in PATH."""
from build import *
import tempfile,time,secrets,sqlite3
JS=r"""
window.addEventListener('load',async()=>{
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 const report=s=>window.kangyouDesktop.report(s);
 const snap=async key=>{await delay(1300);document.getElementById("toast").classList.remove("show");document.querySelectorAll("*").forEach(e=>e.getAnimations().forEach(a=>{try{a.finish()}catch{}}));await delay(220);await window.kangyouDesktop.snapshot(key);};
 const check=(ok,why)=>{if(!ok)throw Error(why+' / '+$ky('toast-text').textContent+' / '+$ky('sync-health').textContent)};
 try{
   const u='训练体验',p='QA_PASSWORD';
   if(RUNSTEP===1){
     await snap('login');
     switchLoginTab('register');
     $ky('reg-username').value=u;
     $ky('reg-password').value=$ky('reg-password2').value=p;
     await doRegister();
     check($ky('login-username').value===u,'signup');
     check(!JSON.stringify(localStorage).includes(p),'local storage');
     let duplicate=await window.kangyouDesktop.rehab('register',{username:u,password:p,role:'patient'});
     check(!duplicate.ok&&duplicate.message.includes('注册'),'duplicate');
     await delay(550);
   }else{
     for(let i=0;i<70&&!$ky('login-username').value;i++)await delay(125);
     check($ky('login-username').value===u&&$ky('login-hint').textContent.includes('已注册'),'reopen');
     $ky('login-password').value=p;await doLogin();
     check(currentUser?.username===u && $ky('st1').textContent==='0','login');
     await snap('dashboard');showLevelChooser();
     check(document.querySelectorAll('.ky-game').length===5,'cards');
     await delay(2650);
     await snap('training');
     $ky('ky-arm').value='4';$ky('ky-hand').value='2';$ky('ky-date').value='2025-05-26';
     $ky('ky-fma').value='20';$ky('ky-side').value='left';$ky('ky-fatigue').value='1';
     let n=0;
     for(const game of TESTGAMES){
       const old=Number($ky('st2').textContent);
       await launchGame(game);
       for(let i=0;i<180&&Number($ky('st2').textContent)<old+2;i++)await delay(220);
       check(Number($ky('st2').textContent)>=old+2,'continuous records '+game);
       const first=await rpc('history');
       await delay(1150);
       const next=await rpc('history');
       check(next.rows[0].game===game&&next.rows[0].sample_count>first.rows[0].sample_count&&next.rows[0].state==='running','live '+game);
       check(Object.keys(next.rows[0].metrics).length>0,'metrics '+game);
       report('live '+game+' '+first.rows[0].sample_count+' -> '+next.rows[0].sample_count);
       for(let i=0;i<85&&$ky('post-form').hidden;i++)await delay(225);
       check(!$ky('post-form').hidden,'end');
       check(Number($ky('st1').textContent)===++n,'count');
       $ky('post-pain').value='2';await saveAfter();
       check((await rpc('history')).rows[0].pain_after===2,'save after');
       await sessionReview(latestSession);
       check($ky('review-pane').textContent.includes('本场记录')&&$ky('review-pane').textContent.includes('20 / 66'),'review');
       $ky('review-pane').hidden=true;
     }
     const sid=latestSession;
     doLogout();
     switchLoginTab('register');
     $ky('reg-username').value='另一账户';$ky('reg-password').value=$ky('reg-password2').value=p;
     await doRegister();$ky('login-password').value=p;await doLogin();
     check(currentUser?.username==='另一账户' && $ky('st1').textContent==='0','isolation');
     if(sid)check(!(await window.kangyouDesktop.rehab('review',{id:sid})).ok,'cross account review');
     doLogout();
   }
   await delay(350);window.kangyouDesktop.done('OK');
 }catch(e){window.kangyouDesktop.done(String(e.message)+' '+e.stack?.slice(0,350))}
});
"""
def test(base,home,games):
    app=home/'app/resources/app'
    shutil.copytree(base,home/'app',ignore=shutil.ignore_patterns('games','*.zip.bak'))
    source=(home/'app/runtime/service.py').read_text('utf8')
    source=source.replace("ROOT.parent/'resources/app/games'",'Path('+repr(str(base/'resources/app/games'))+')')
    source=source.replace('[str(exe)]',"""[str(exe),'-batchmode','-nographics','-noaudio','-silent-crashes','-logFile',str(DATA/(game+'.log'))]""")
    source=source.replace("code=child.wait()","limit=time.time()+36\n            while time.time()<limit and child.poll() is None:\n                if any(folder.glob('*.json')) or history(self.user['account'])['rows'][0]['sample_count']>0: break\n                time.sleep(.25)\n            time.sleep(9)\n            if child.poll() is None:child.terminate()\n            code=child.wait()")
    (home/'app/runtime/service.py').write_text(source,encoding='utf8')
    pre=app/'preload.js'
    pre.write_text(pre.read_text('utf8').replace('rehab:(op,data)',"report:s=>ipcRenderer.send('report',s),snapshot:k=>ipcRenderer.invoke('snapshot',k),done:x=>ipcRenderer.send('qa-done',x),rehab:(op,data)"),encoding='utf8')
    main=app/'main.js'
    main.write_text(main.read_text('utf8').replace("win.show();win.maximize()","").replace("width:1360,height:860","width:1480,height:980").replace('contextIsolation:true','backgroundThrottling:false,contextIsolation:true')+"""
ipcMain.handle('snapshot',async(e,k)=>{
  let im=await win.webContents.capturePage();
  let pic=im.resize({width:1184,quality:'best'}).toJPEG(87);
  fs.writeFileSync(path.join(process.env.QA_ROOT,k+'.jpg'),pic);
});
ipcMain.on('report',(_,v)=>fs.appendFileSync(path.join(__dirname,'progress'),v+'\\n'));
ipcMain.on('qa-done',async(e,value)=>{
 fs.writeFileSync(path.join(__dirname,'result-'+process.env.PHASE+'.txt'),String(value));
 await win.webContents.session.flushStorageData();
 app.quit();
});
setTimeout(()=>app.quit(),230000);
""",encoding='utf8')
    page=app/'app/index.html'
    template=page.read_text('utf8')
    pwd=secrets.token_hex(16)
    for phase in ('1','2'):
        injector=JS.replace('RUNSTEP',phase).replace('QA_PASSWORD',pwd).replace('TESTGAMES',json.dumps(games))
        page.write_text(template.replace('</body>','<script>'+injector+'</script></body>'),encoding='utf8')
        exe=home/'app'/NAME
        env=dict(os.environ,PHASE=phase,QA_ROOT=str(ROOT/'tmp'),PYTHONPATH='',PYTHONHOME='',LOCALAPPDATA=str(home/'模拟环境'),APPDATA=str(home/'roam'),PATH=os.pathsep.join([str(Path(os.environ['SystemRoot'])/'System32'),os.environ['SystemRoot']]))
        r=subprocess.run([str(exe),'--user-data-dir='+str(home/'profile'),'--disable-gpu','--mute-audio','--force-device-scale-factor=1'],cwd=exe.parent,
            env=env,creationflags=subprocess.CREATE_NO_WINDOW,timeout=245,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        result=app/('result-'+phase+'.txt')
        if (app/'progress').exists():print((app/'progress').read_text('utf8'),flush=True)
        assert result.exists(),('app did not report',r.returncode)
        status=result.read_text('utf8').replace(pwd,'[redacted]')
        print('Desktop phase',phase,status,flush=True)
        if status!='OK':
            for p in home.rglob('*.log'):
                if p.stem in GAME:shutil.copy2(p,ROOT/'tmp'/p.name)
            import sqlite3 as check_db
            conn=check_db.connect(next(home.rglob('training.sqlite3')))
            print(conn.execute('SELECT game,sample_count,state FROM rehab_session').fetchall());conn.close()
        assert status=='OK'
    db=sqlite3.connect(next(home.rglob('training.sqlite3')))
    assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
    assert len(db.execute('SELECT * FROM rehab_session_review').fetchall())==len(games)
    assert db.execute('SELECT count(*) FROM rehab_account').fetchone()[0]==2
    assert db.execute('SELECT count(*) FROM rehab_auth_event').fetchone()[0]==4
    assert all(pwd not in r[0] for r in db.execute('SELECT password_hash FROM rehab_account'))
    print('SQLite integrity, password hashes, isolation, login audit passed')
    db.close()
    time.sleep(1)
if __name__=='__main__':
    (ROOT/'tmp').mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT/'tmp') as tmp:
        test(Path(sys.argv[1]).resolve() if len(sys.argv)>1 else DIST,Path(tmp),(['forearm','fusion'] if 'forearm' in sys.argv else (list(GAME) if 'games' in sys.argv else [])))
