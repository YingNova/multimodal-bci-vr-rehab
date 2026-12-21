const $ky=id=>document.getElementById(id);
let authBusy=false, syncing=false, initializedFor='', launching=false, latestSession=null, postSession=null;
const titles={arm:'大臂时钟',forearm:'前臂旋前旋后',hand:'对指与握放',brain:'注意力与头动',fusion:'多模态融合'};
const states={starting:'启动中',running:'采集中',closed:'已退出',interrupted:'已中断',launch_failed:'启动失败'};
function legacyAccount(name){
  let pools;
  try{pools=JSON.parse(localStorage.getItem('ky_users_db')||'{}')}catch(e){return}
  for(const [pool,role] of [['patients','patient'],['doctors','doctor'],['caregivers','caregiver']]){
    const user=(pools[pool]||[]).find(a=>a.username.toLowerCase()===name.toLowerCase());
    if(user)return {user,role,pools,pool};
  }
}
async function rpc(op,data={}){
  const reply=await window.kangyouDesktop.rehab(op,data);
  if(!reply.ok)throw Error(reply.message);
  return reply.data;
}
function rememberAccount(name,role){
  localStorage.setItem('ky_registered_v2',JSON.stringify({name,role}));
  $ky('login-username').value=name;
  $ky('login-hint').textContent='此设备上的账号已注册，请输入密码登录。';
  pickRole(role);
}
async function showPrevious(){
  const previous=JSON.parse(localStorage.getItem('ky_registered_v2')||'null');
  const oldSession=JSON.parse(localStorage.getItem('ky_session')||'null');
  localStorage.removeItem('ky_session');
  const saved=Object.values(JSON.parse(localStorage.getItem('ky_users_db')||'{}')).flat();
  const name=previous?.name||oldSession?.u||saved[0]?.username;
  if(!name)return;
  try {
    const found=await rpc('exists',{username:name});
    if($ky('login-username').value||currentUser)return;
    if(found.exists)rememberAccount(name,previous?.role||'patient');
    else if(legacyAccount(name)){
      $ky('login-username').value=name;
      $ky('login-hint').textContent='已有本机注册记录。用原密码登录后，将迁入数据库。';
    }
  }catch(e){$ky('login-hint').textContent=e.message}
}
async function authenticateForm(register){
  if(authBusy)return;
  const prefix=register?'reg':'login';
  const username=$ky(prefix+'-username').value.trim(),password=$ky(prefix+'-password').value;
  if(!username||!password)return showToast('请填写用户名和密码','err');
  authBusy=true;
  try{
    const local=legacyAccount(username);
    if(register){
      if(local)throw Error('此账号已在本机注册，请使用原密码登录。');
      if(password!==$ky('reg-password2').value)throw Error('两次输入的密码不一致。');
      await rpc('register',{username,password,email:$ky('reg-email').value.trim(),role:regRole});
      rememberAccount(username,regRole);
      switchLoginTab('login');
      $ky('reg-password').value=$ky('reg-password2').value=$ky('login-password').value='';
      $ky('login-password').focus();
      showToast('注册成功，账号已保存。请登录。','ok');
    }else{
      // An existing database identity always wins. Never overwrite it from a local cache.
      if(local && local.user.password===password && !(await rpc('exists',{username})).exists){
        await rpc('register',{username,password,email:local.user.email,role:local.role});
      }
      const user=await rpc('login',{username,password});
      if(local && local.user.password===password){
        local.pools[local.pool]=local.pools[local.pool].filter(a=>a!==local.user);
        localStorage.setItem('ky_users_db',JSON.stringify(local.pools));
      }
      rememberAccount(user.username,user.role);
      $ky('login-password').value='';
      currentUser={...user,name:user.username};
      initializedFor='';
      $ky('session-form').reset();
      $ky('post-form').reset();
      $ky('review-pane').replaceChildren(); $ky('review-pane').hidden=true;
      postSession=null;
      enterApp();
      await refreshHistory();
    }
  }catch(e){showToast(e.message||'连接失败，请重试','err')}
  finally{authBusy=false}
}
function doLogin(){return authenticateForm(false)}
function doRegister(){return authenticateForm(true)}
function renderSelfProfile(){
  $ky('self-profile').textContent='当前账号 · '+currentUser.username;
  $ky('self-assess').textContent='可在训练前录入已有的上肢和手部分期。';
  $ky('self-advice').textContent='暂无已关联的医生建议。';
}
function renderSelfAssess(){refreshHistory()}
function refreshGameStates(){}
function showLevelChooser(){switchView('training')}
function renderTimeline(id,rows) {
  const ul=$ky(id);
  ul.replaceChildren();
  if(!rows.length) ul.textContent='暂无训练记录。请从康复训练页启动游戏。';
  for(const r of rows){
    const li=document.createElement('li');
    const at=new Date(r.started_at.replace(' ','T')+'Z').toLocaleString('zh-CN',{hour12:false});
    const time=document.createElement('span'),main=document.createElement('span');
    time.className='tl-time'; time.style.minWidth='145px';time.textContent=at;
    const status=r.state==='running'&&r.captured_at&&Date.now()-Date.parse(r.captured_at.replace(' ','T')+'Z')>12000?'等待新数据':states[r.state];
    main.className='tl-main';
    main.textContent=titles[r.game]+' · '+status+'　'+r.sample_count+' 条采样 / '+r.valid_count+' 条信号有效'+
      (r.practice_count?' · 练习 '+r.practice_count+' 条':'')+'　'+sampleText(r.metrics);
    li.append(time,main);
    if(id==='train-timeline'){
      const btn=document.createElement('button');
      btn.type='button';btn.className='btn btn-outline';btn.style.cssText='margin-left:auto;padding:5px 12px;white-space:nowrap';
      btn.textContent='详情';btn.onclick=()=>sessionReview(r.id);li.append(btn);
    }
    ul.append(li);
  }
}
function sampleText(m){
  const parts=[];
  function show(key,name,unit=''){if(m[key]!=null)parts.push(name+' '+m[key]+unit)}
  show('fusion_Step','环节'); show('arm_Angle','抬臂','°'); show('arm_Score','游戏得分');
  show('forearm_guidedScore','旋转得分');show('hand_currentScore','手部得分');
  show('bci_Attention','注意力');show('bci_BankDegrees','头倾','°');
  show('bci_gamePoints','积分');return parts.join(' · ');
}
function optNum(id){
  const field=$ky(id);
  if(!field.checkValidity())throw Error('请按标注的范围填写整数。');
  return field.value===''?null:Number(field.value)
}
async function launchGame(game){
  if(launching)return;
  launching=true;
  try{
    const values={game,side:$ky('ky-side').value,assistance:$ky('ky-assist').value,date:$ky('ky-date').value,
      arm:optNum('ky-arm'),hand:optNum('ky-hand'),fma:optNum('ky-fma'),pain:optNum('ky-pain'),fatigue:optNum('ky-fatigue')};
    await rpc('launch',values);
    showToast('已启动'+titles[game]+'，训练记录归入当前账号。','ok');
    $ky('ky-pain').value=$ky('ky-fatigue').value='';
    await refreshHistory();
  }catch(e){showToast(e.message,'err')}
  finally{launching=false}
}

async function refreshHistory(){
  const user=currentUser;
  if(!user||syncing)return;
  syncing=true;
  try{
    const {rows,stats,queueError}=await rpc('history');
    if(currentUser!==user)return;
    const last=rows[0];
    const status=$ky('sync-health');
    const stale=last?.state==='running' && last.captured_at && Date.now()-Date.parse(last.captured_at.replace(' ','T')+'Z')>12000;
    status.textContent=queueError?'数据待补传':stale?'等待游戏数据':last?.state==='running'?'同步中 · '+last.sample_count+' 条':'数据库已连接';
    status.className='chip '+(queueError||stale?'chip-orange':'chip-green');
    renderTimeline('dash-timeline',rows.slice(0,6));
    renderTimeline('train-timeline',rows);
    const labels=['有采样的场次','累计采样','信号有效采样','有采样的游戏种类'];
    [stats.sessions,stats.samples,stats.valid,stats.games].forEach((v,i)=>{
      $ky('st'+(i+1)).textContent=v;
      document.querySelectorAll('#view-dashboard .stat-label')[i].textContent=labels[i];
    });
    const hasPost=last&&['closed','interrupted'].includes(last.state);
    $ky('post-form').hidden=!hasPost;
    if(hasPost&&postSession!==last.id){
      postSession=last.id;
      $ky('post-title').textContent='最近一次 · '+titles[last.game]+' / 训练后自评';
      $ky('post-pain').value=last.pain_after??'';
      $ky('post-fatigue').value=last.fatigue_after??'';
    }
    latestSession=last?.id;
    if(!hasPost)postSession=null;
    if(initializedFor!==user.account){
      initializedFor=user.account;
      if(last)for(const [id,key] of Object.entries({side:'affected_side',arm:'arm_stage',hand:'hand_stage',fma:'fma_ue',date:'assessed_on',assist:'assistance'}))
        $ky('ky-'+id).value=last[key]??'';
    }
    const patientStats=document.querySelectorAll('#patient-self .es-val');
    [stats.sessions,stats.samples,stats.valid,last?.fma_ue??'—'].forEach((v,i)=>{if(patientStats[i])patientStats[i].textContent=v});
    if(last)$ky('self-assess').textContent='最近记录 · 上肢 '+(last.arm_stage??'未评估')+' / 手 '+(last.hand_stage??'未评估')+' · '+(last.assessed_on||'未填评估日期');
  }catch(e){
    $ky('sync-health').textContent='连接异常 · 正在重试';
    $ky('sync-health').className='chip chip-orange';
  }finally{syncing=false}
}
async function saveAfter(){
  try{
    await rpc('after',{id:latestSession,pain:optNum('post-pain'),fatigue:optNum('post-fatigue')});
    showToast('已保存训练后自评。','ok');
    if(!$ky('review-pane').hidden && $ky('review-pane').dataset.session===latestSession)await sessionReview(latestSession);
    await refreshHistory();
  }catch(e){showToast(e.message,'err')}
}
document.addEventListener('DOMContentLoaded',()=>{
  showPrevious().catch(()=>showToast('未读取到旧账号，可直接登录。','info'));
  setInterval(refreshHistory,2500);
});
