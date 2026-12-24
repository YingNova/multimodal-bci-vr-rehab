 function paint(p){
   person=p;
   const banner=reminder(p)+'<div class="card panel measures">'+measurements(p)+'</div>';
   if(doc()){
     $('view-patient').innerHTML=`<div class="vh"><h2>${html(p.name||p.username)}<span class="vh-sub">患者档案 · ${html(p.username)}</span></h2>${btn('portal.loadList()','全部患者','arrow-left',true)}</div>
       <p class="hint">${html([p.sex,p.age==null?'':p.age+' 岁',p.diagnosis,p.onset?'发病 '+p.onset:'','最近就诊 '+(p.visit?.day||'未登记'),'游戏等级 '+(p.quiz?.level||'未自评')].filter(Boolean).join('　·　'))}</p>`+banner+visitForm(p)+visitList(p)+graphs(p);
   }else{
     $('view-patient').innerHTML='<div class="vh"><h2>我的档案<span class="vh-sub">个人信息与就诊记录</span></h2></div>'+banner+
       '<div class="panels">'+profile(p)+card('游戏自评','clipboard-check',assessment(p)+btn("switchView('training')","进入康复训练","gamepad"))+'</div>'+visitList(p);
     $('view-progress').innerHTML='<div class="vh"><h2>康复进度<span class="vh-sub">个人训练与评估记录</span></h2>'+btn('portal.detail()','刷新','rotate',true)+'</div>'+graphs(p)+visitList(p);
     renderGames(p);$('follow-home').innerHTML=reminder(p);
     $('next-text').innerHTML=p.quiz?'<b>游戏等级 · '+p.quiz.level+'</b>　'+(p.quiz.game?'本次推荐 '+titles[p.quiz.game]:'请先咨询康复专业人员'): '首次训练请先完成 10 题自评';
   }
 }
 function reminder(p){
   if(!p.visit?.due)return '';
   const diff=Math.round((Date.parse(p.visit.due)-Date.parse(day()))/86400000);
   return `<div class="reminder ${diff<=0?'soon':''}">${icon('calendar-check')} ${diff===0?'今天复诊':diff<0?'复诊日期已过，请核对就诊记录':'距复诊还有 '+diff+' 天'}　·　${p.visit.due}</div>`;
 }
 function table(keyword=''){
   const q=keyword.trim().toLowerCase();
   const filter=$('pat-filter').value;
   const rows=people.filter(p=>filter==='due'?p.visit?.due&&p.visit.due<=day():filter==='survey'?!p.quiz:filter==='planned'?p.visit?.due&&p.visit.due>day():true).filter(p=>[p.name,p.username,p.diagnosis,p.id.slice(0,8)].some(x=>x?.toLowerCase().includes(q)));
   $('pat-count').textContent='显示 '+rows.length+' / '+people.length+' 位患者';
   $('directory').innerHTML=rows.length?dataTable(['患者 / 账号','性别 · 年龄','诊断','Brunnstrom<br>上肢 / 手','游戏等级','最近就诊','最近训练','场次',''],rows.map((p,i)=>`<tr>
    <td><div class="row"><span class="face" style="background:${colors[i%5]}">${html((p.name||p.username)[0])}</span><div><b>${html(p.name||p.username)}</b><small>${html(p.username)} · ${p.id.slice(0,8)}</small></div></div></td>
    <td>${p.sex||'—'} · ${n(p.age)}</td><td class="long">${html(p.diagnosis)||'未填写'}</td><td>${tag(roman(p.arm?.value)+' / '+roman(p.hand?.value))}</td>
    <td>${p.quiz?.level||'未自评'}</td><td>${p.visit?.day||'—'}<small>${p.visit?.due?'复诊 '+p.visit.due:''}</small></td><td>${local(p.last).slice(0,10)}<small>${titles[p.latest?.game]||''}</small></td><td>${p.sessions}</td>
    <td><button type="button" class="link" onclick="portal.detail('${p.id}')">查看档案 ${icon('chevron-right')}</button></td></tr>`)):empty(q||filter?'没有符合当前条件的患者。':'暂无授权患者。请患者在此版本的「我的档案」填写医生账号并保存。');
 }
 async function loadList(){
   const token=++seq;
   person=null;
   try{
     const list=await call('list'); if(token!==seq||!doc())return;
     people=list;
     $('clinician').innerHTML=stats([['在管患者',list.length],['今日就诊',list.filter(p=>p.visit?.day===day()).length],['待复诊',list.filter(p=>p.visit?.due&&p.visit.due<=day()).length],['有训练记录',list.filter(p=>p.sessions).length]])+
      card('患者中心','hospital-user',`<div class="row"><span class="grow">请患者在「我的档案」关联医生账号 <b>${html(currentUser.username)}</b>。授权后可查看进度和登记就诊。</span>${btn("switchView('patient')",'管理档案','users')}</div>`)+
      card('近期训练','clock',list.some(p=>p.last)?list.filter(p=>p.last).sort((a,b)=>b.last.localeCompare(a.last)).slice(0,8).map(p=>`<p class="recent"><b>${html(p.name||p.username)}</b>　${local(p.last)}　·　累计 ${p.sessions} 场</p>`).join(''):empty('暂无患者训练记录'));
     $('view-patient').innerHTML=`<div class="vh"><h2>患者中心<span class="vh-sub">患者档案与就诊管理</span></h2>${btn('portal.loadList()','刷新','rotate',true)}</div><div class="card panel"><div class="row"><input type="search" id="pat-search" placeholder="搜索姓名、账号、编号或诊断" oninput="portal.table(this.value)"><select id="pat-filter" aria-label="筛选患者" onchange="portal.table(document.getElementById('pat-search').value)"><option value="">全部患者</option><option value="due">待复诊（含今日）</option><option value="planned">已安排复诊</option><option value="survey">未完成自评</option></select><span class="chip chip-blue" id="pat-count"></span></div><div id="directory"></div><p class="hint">仅显示授权给 ${html(currentUser.username)} 的患者。分期优先显示最近的医生评估，详情中标注来源。</p></div>`;
     table();
   }catch(e){if(token===seq)showToast(e.message,'err')}
 }
 async function detail(id){
   const token=++seq;
   try{const data=await call('detail',{id});if(token===seq){paint(data);if(id)$('main').scrollTop=0}}
   catch(e){if(token===seq){showToast(e.message,'err');if(doc())loadList()}}
 }
 async function save(form,action){
   if(busy)return;
   const token=++seq;
   busy=true;
   try{
     const d=form?Object.fromEntries(new FormData(form)):{answers:[...assessAnswers]};
     for(const k of ['arm','hand','fma','age'])if(k in d)d[k]=d[k]===''?null:Number(d[k]);
     if(action==='visit')d.id=person.id;
     const p=await call(action,d);
     if(token!==seq)return;
     paint(p);
     if(action==='quiz'){
       cancelAssess();switchView('training');
       showLevel(p.quiz);
     }else showToast(action==='visit'?'已保存就诊记录':'已保存档案','ok');
   }catch(e){if(token===seq)showToast(e.message,'err')}
   finally{busy=false}
 }
 function reset(){
   seq++;person=null;people=[];clearEEG();cancelAssess();assessAnswers=[];
   closeLevel();samples=[];$('sb-demo').hidden=true;
   for(const k of ['follow-home','clinician','view-patient','view-demo','view-progress','next-text','starter','game-list','review-pane','train-timeline','dash-timeline','chat-box'])$(k)?.replaceChildren();
   document.querySelectorAll('.modal-mask.show').forEach(x=>x.classList.remove('show'));
   if($('agent-input'))$('agent-input').value='';
   if(typeof resetAgent==='function')resetAgent();
 }
 function start(){
   $('sb-patient-lbl').textContent=doc()?'患者中心':'我的档案';
   $('sb-scale').hidden=!doc();
   $('sb-demo').hidden=!doc();
   $('sb-progress').hidden=doc();
   document.querySelector('[data-view=training]').hidden=doc();
   $('clinician').hidden=!doc();$('individual').hidden=doc();
   if(!doc())renderGames(null);
   if(typeof agentWelcome==='function')agentWelcome();
 }
 function view(v){
   if(v==='eeg'&&!eeg&&!reader)clearEEG();
   if(doc()){if(v==='demo')openDemo();else if(['patient','dashboard'].includes(v))loadList()}
   else if(v==='patient'||v==='progress'||!person)detail();
 }
 function clearEEG(){
   if(reader)reader.terminate();
   reader=null;eeg=null;activeFile=null;
   $('eeg-report').replaceChildren();
   $('eeg-src').textContent='未导入文件';
   $('eeg-status').textContent='选择 EDF、BDF 或频段汇总 CSV。文件在本机读取，退出账号后清除预览。';
   $('eeg-channel').hidden=true;
   $('eeg-channel').replaceChildren();
 }
 const fmt=v=>Number.isFinite(v)?Number(v.toPrecision(4)):'—';
 function display(result){
   eeg=result;
   const {format,channels,index,rows,fs}=result;
   const real=!['CSV','演示数据'].includes(format);
   const loc=$('eeg-channel');
   loc.hidden=!real;
   loc.replaceChildren(...channels.map((name,i)=>new Option(name,i,false,i===index)));
   $('eeg-src').textContent=activeFile?activeFile.name:'演示数据 · 模拟信号';
   $('eeg-status').textContent=real?`${format}　·　${channels.length} 个可选通道　·　${fs} Hz　·　${fmt(result.duration)} 秒　·　${rows.length} 段　${result.discontinuous?'分段记录，按采集顺序显示':'每段最长 2 秒'}`:
      format+' · '+rows.length+' 条记录';
   const avg=k=>{const a=rows.filter(r=>Number.isFinite(r[k]));return a.length?a.reduce((s,v)=>s+v[k],0)/a.length:null};
   const keys=['delta','theta','alpha','smr','beta','erd','accuracy','attention','relaxation'];
   const names=['δ','θ','α','SMR','β','ERD (%)','准确率 (%)','专注度','放松度'];
   const step=Math.ceil(rows.length/120),samples=[];
   for(let i=0;i<rows.length;i+=step){
     const group=rows.slice(i,i+step);
     const value={label:real?fmt(group[0].time)+'s':String(group[0].session)};
     keys.forEach(k=>{const a=group.filter(r=>Number.isFinite(r[k]));if(a.length)value[k]=a.reduce((s,r)=>s+r[k],0)/a.length});
     samples.push(value);
   }
   const plot=(a,b)=>line('频段趋势',samples.map(v=>v.label),keys.slice(a,b).map((k,i)=>[names[i+a],colors[(a+i)%5],samples.map(s=>s[k])]));
   const cols=keys.map((k,i)=>i).filter(i=>avg(keys[i])!=null);
   const info=real?'所选通道 · '+html(channels[index]):format;
   $('eeg-report').innerHTML=stats(['alpha','beta','smr','theta'].map((k,i)=>[[ 'α','β','SMR','θ'][i]+' 平均功率 (μV²)',fmt(avg(k))]))+
    card(info+' · 频段功率趋势 (μV²)','chart-line',plot(0,5)+`<p class="hint">δ 0.5–4 Hz　θ 4–8 Hz　α 8–13 Hz　SMR 12–15 Hz　β 13–30 Hz。${step>1?'每 '+step+' 段取均值绘图。':''}原始信号未去伪迹，仅作浏览。</p>`)+
    (cols.some(i=>i>=5)?card('文件附带指标','chart-line',plot(5,9)):'')+
    card('最近 12 条 · '+info,'table',dataTable([real?'起点 (秒)':'序号',...cols.map(i=>names[i])],rows.slice(-12).map(v=>'<tr><td>'+html(real?fmt(v.time):v.session)+'</td>'+cols.map(i=>'<td>'+fmt(v[keys[i]])+'</td>').join('')+'</tr>')));
 }
 function read(file,index){
   if(!file)return;
   clearEEG();activeFile=file;$('eeg-src').textContent=file.name;
   $('eeg-status').textContent='正在解析信号…';
   const fail=msg=>{clearEEG();$('eeg-status').textContent='导入失败 · '+msg;showToast(msg,'err')};
   try{
     const w=reader=new Worker('eeg.js');
     w.onmessage=({data})=>{
       if(w!==reader)return;
       w.terminate();reader=null;
       if(data.error)return fail(data.error);
       try{display(data)}catch(e){fail(e.message)}
     };
     w.onerror=e=>{if(reader===w)fail(e.message||'分析组件加载失败，请检查安装文件。')};
     w.postMessage({file,index});
   }catch(e){fail(e.message)}
 }
 function demo(){
   clearEEG();display({format:'演示数据',channels:[],rows:Array.from({length:20},(_,i)=>({session:i+1,alpha:5+Math.sin(i*.6),beta:3+Math.cos(i*.62),smr:4+.1*i,delta:2+.4*Math.sin(i),theta:3+.5*Math.cos(i)}))});
 }
 function summary(){
   return eeg?eeg.format+' 共 '+eeg.rows.length+' 段。'+['alpha','beta','smr','theta'].map(k=>{const vals=eeg.rows.filter(v=>Number.isFinite(v[k]));return k+' 平均 '+(vals.length?fmt(vals.reduce((a,r)=>a+r[k],0)/vals.length)+' μV²':'未提供')}).join('，'):'尚未导入数据。';
 }
 return {filterGame,start,reset,view,loadList,detail,table,save,read,clearEEG,demo,summary,channel:i=>read(activeFile,Number(i)),closeLevel,showCase,renderDemo};
})();
function submitAssess(){return portal.save(null,'quiz')}
