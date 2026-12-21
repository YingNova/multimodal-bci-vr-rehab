"""End-to-end smoke test using a new database, a copy of the app and a temporary Chromium profile."""
from test_mysql import sandbox_db
import json, os, secrets, shutil, subprocess, tempfile, time
from pathlib import Path
from prepare import APP,ROOT,RELEASE
import service as s

JS=r"""
window.addEventListener('load',async()=>{
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const check=(ok,step)=>{if(!ok)throw Error(step+' / '+$ky('toast-text').textContent+' / '+$ky('sync-health').textContent)};
 try{
   const u='QA_TEMP',p='QA_PASSWORD';
   if(PHASE===1){
     check(Boolean(window.kangyouDesktop?.rehab),'bridge');
     switchLoginTab('register');
     $ky('reg-username').value=u;
     $ky('reg-email').value='test@example.invalid';
     $ky('reg-password').value=$ky('reg-password2').value=p;
     await doRegister();
     check($ky('login-username').value===u && regRole==='patient','signup');
     check(!localStorage.getItem('ky_session')&&!JSON.stringify(localStorage).includes(p),'password');
     await wait(400);
   }else{
     for(let i=0;i<90 && !$ky('login-username').value;i++)await wait(100);
     check($ky('login-username').value===u && $ky('login-hint').textContent.includes('已注册'),'reopen');
     $ky('login-password').value=p;
     await doLogin();
     check(currentUser?.username===u && $ky('st1').textContent==='0','login and stats');
     showLevelChooser();
     check(document.querySelectorAll('.ky-game').length===5,'cards');
     $ky('ky-arm').value='4';$ky('ky-hand').value='2';$ky('ky-date').value='2024-05-26';
     $ky('ky-fma').value='20';$ky('ky-side').value='left';$ky('ky-fatigue').value='1';
     await launchGame('arm');
     for(let i=0;i<60 && Number($ky('st2').textContent)<2;i++)await wait(250);
     check($ky('st1').textContent==='1'&&Number($ky('st2').textContent)>=2,'live counts');
     check($ky('train-timeline').textContent.includes('大臂时钟'),'timeline');
     for(let i=0;i<80 && $ky('post-form').hidden;i++)await wait(250);
     check(!$ky('post-form').hidden,'end');
     $ky('post-pain').value='2';await saveAfter();
     check((await rpc('history')).rows[0].pain_after===2,'save after');
     await sessionReview(latestSession);
     check($ky('review-pane').textContent.includes('本场记录')&&$ky('review-pane').textContent.includes('20 / 66'),'session review');
     doLogout();
     localStorage.setItem('ky_users_db',JSON.stringify({patients:[{username:'QA_old',password:p,email:'old@example.invalid'}]}));
     $ky('login-username').value='QA_old';$ky('login-password').value=p;
     await doLogin();
     check(currentUser?.username==='QA_old'&&$ky('st1').textContent==='0'&&!localStorage.getItem('ky_users_db').includes(p),'local migrate and isolation');
     doLogout();
   }
   window.kangyouDesktop.done('OK');
 }catch(e){window.kangyouDesktop.done(String(e.message)+' '+e.stack?.slice(0,360))}
});
"""
def test(folder,name):
    app=folder/'Release/resources/app'
    shutil.copytree(RELEASE,folder/'Release',ignore=shutil.ignore_patterns('games','config.json','*.zip','*.md','*.txt'))
    source=(ROOT/'service.py').read_text('utf8')
    original="DB_NAME='stroke_rehab_game'"
    assert original in source and name.startswith('ky_qa_')
    source=source.replace(original,'DB_NAME='+repr(name))
    source=source.replace("ROOT/'Release/resources/app/games'",'Path('+repr(str(APP/'games'))+')')
    source=source.replace('[str(exe)]',"""[str(exe),'-batchmode','-nographics','-noaudio','-silent-crashes','-logFile',str(ROOT/'qa.log')]""")
    source=source.replace("code=child.wait()","time.sleep(8); child.terminate(); code=child.wait()")
    (folder/'service.py').write_text(source,encoding='utf8')
    pre=app/'preload.js'
    pre.write_text(pre.read_text('utf8').replace('rehab:(op,data)',"done:x=>ipcRenderer.send('qa-done',x),rehab:(op,data)"),encoding='utf8')
    main=app/'main.js'
    main.write_text(main.read_text('utf8').replace("win.show(); if (win.maximize) win.maximize();","").replace('show: false,','show:false, paintWhenInitiallyHidden:true,').replace('contextIsolation: true,','backgroundThrottling:false,contextIsolation:true,')+"""
ipcMain.on('qa-done',async(e,value)=>{
 fs.writeFileSync(path.join(__dirname,'result-'+process.env.PHASE+'.txt'),String(value));
 await win.webContents.session.flushStorageData();
 app.quit();
});
setTimeout(()=>app.quit(),48000);
""",encoding='utf8')
    page=app/'app/index.html'
    base=page.read_text('utf8')
    pwd=secrets.token_hex(15)
    for phase in ('1','2'):
        injector=JS.replace('PHASE',phase).replace('QA_PASSWORD',pwd)
        page.write_text(base.replace('</body>','<script>'+injector+'</script></body>'),encoding='utf8')
        exe=next((folder/'Release').glob('*.exe'))
        r=subprocess.run([str(exe),'--user-data-dir='+str(folder/'profile'),'--disable-gpu','--mute-audio'],cwd=exe.parent,
            env=dict(os.environ,PHASE=phase),creationflags=subprocess.CREATE_NO_WINDOW,timeout=55,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        result=app/('result-'+phase+'.txt')
        assert result.exists(),('app did not report',r.returncode)
        status=result.read_text('utf8').replace(pwd,'[redacted]')
        print('Desktop phase',phase,status,flush=True)
        assert status=='OK'
    with s.transaction() as c:
        c.execute("SELECT sample_count s,valid_count v,game,affected_side,arm_stage,hand_stage,fma_ue FROM rehab_latest")
        row=c.fetchone()
        print('DB summary',row,flush=True)
        assert row['s']>=2 and row['v']==0 and row['arm_stage']==4 and row['hand_stage']==2 and row['fma_ue']==20
    time.sleep(1)
if __name__=='__main__':
    with sandbox_db() as name:
        with tempfile.TemporaryDirectory(dir=ROOT) as d:
            test(Path(d),name)
