'use strict';
const portal=(()=>{
 const $=$ky;
 const html=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
 const colors=['#377ec6','#14a092','#da9043','#8059c7','#3659a6'];
 const icon=(name)=>`<i class="fas fa-${name}" aria-hidden="true"></i>`;
 const local=t=>t?new Date(t.replace(' ','T')+'Z').toLocaleString('sv-SE',{hour12:false}).slice(0,16):'—';
 const day=()=>new Date().toLocaleDateString('sv-SE');
 const n=v=>v==null?'—':v;
 const roman=v=>['—','Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ'][v||0];
 const tag=t=>`<span class="chip chip-blue">${html(t)}</span>`;
 const empty=t=>`<p class="hint empty">${html(t)}</p>`;
 const card=(title,ico,body)=>`<article class="card panel"><h3>${icon(ico)}${title}</h3>${body}</article>`;
 const field=(key,title,type='text',value='',opts='')=>`<label>${title}<input name="${key}" type="${type}" value="${html(value)}" ${opts}></label>`;
 const options=(key,title,list,chosen)=>`<label>${title}<select name="${key}"><option value="">未记录</option>${list.map(([v,t])=>`<option value="${v}" ${chosen===v?'selected':''}>${t}</option>`).join('')}</select></label>`;
 const stage=(k,l)=>options(k,l,[1,2,3,4,5,6].map(x=>[x,roman(x)+' 期']));
 const btn=(action,name,ico='arrow-right',alt=false)=>`<button type="button" class="btn btn-${alt?'outline':'primary'}" onclick="${action}">${icon(ico)}${name}</button>`;
 const call=(action,d={})=>rpc('care',{action,...d});
 const doc=()=>currentUser?.role==='doctor';
 const stats=pairs=>`<div class="kpis">${pairs.map(([a,b],i)=>`<div class="card"><small style="color:${colors[i]}">${a}</small><strong>${html(b)}</strong></div>`).join('')}</div>`;
 const measurements=p=>['arm','hand','fma'].map((k,i)=>`<div><small>${['Brunnstrom · 上肢','Brunnstrom · 手','FMA-UE · 运动分'][i]}</small><b>${p[k]?(i===2?p[k].value+' / 66':roman(p[k].value)+' 期'):'未评估'}</b><small>${p[k]?[p[k].src,p[k].day].filter(Boolean).join(' · '):'暂无记录'}</small></div>`).join('');
 const dataTable=(headers,rows)=>`<div class="scroll"><table><thead><tr>${headers.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
 const line=(title,labels,series,yMax)=>{
   const vals=series.flatMap(s=>s[2].filter(Number.isFinite));
   if(!vals.length)return empty('暂无可绘制的记录');
   const high=yMax||Math.max(1,Math.ceil(Math.max(...vals)*1.08)), low=Math.min(0,...vals);
   const W=560,H=202,x=i=>labels.length===1?285:48+i*476/(labels.length-1),y=v=>166-(v-low)*142/(high-low);
   let out=`<svg class="trace" viewBox="0 0 ${W} ${H}" role="img" aria-label="${html(title)}">`;
   for(let j=0;j<=4;j++){
     const a=low+(high-low)*j/4;
     out+=`<path stroke="#e7edf5" d="M46 ${y(a)}H526"/><text x="38" y="${y(a)+4}" text-anchor="end">${+a.toFixed(2)}</text>`;
   }
   series.forEach(([name,color,values])=>{
     let path='',dot='',start=true;
     values.forEach((a,i)=>{
       if(!Number.isFinite(a)){start=true;return}
       path+=(start?'M':'L')+x(i)+' '+y(a);start=false;
       if(labels.length<50)dot+=`<circle cx="${x(i)}" cy="${y(a)}" r="4.5" stroke="white" stroke-width="1.4" fill="${color}"><title>${html(labels[i])} · ${name} ${+a.toFixed(4)}</title></circle>`;
     });
     out+=`<path d="${path}" fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="2.8"/>${dot}`;
   });
   for(let i of new Set(Array.from({length:Math.min(6,labels.length)},(_,i)=>Math.round((labels.length-1)*i/Math.max(1,Math.min(5,labels.length-1))))))
      out+=`<text x="${x(i)}" y="190" text-anchor="middle">${html(labels[i]).slice(0,11)}</text>`;
   return out+'</svg><div class="keys">'+series.map(([a,c,b])=>b.some(Number.isFinite)?`<span><i style="background:${c}"></i>${a}</span>`:'').join('')+'</div>';
 };
 const games={
  arm:['clock','四季 · 天空时钟','肩外展与保持','摄像头','让肩关节对准钟面中心，按提示抬臂，让指针靠近亮起的刻度。','选择左右侧和目标角度。到达目标后等待计时结束，再缓慢放下手臂。可在画面右侧查看保持进度。'],
  forearm:['rotate','节奏 · 星光舞台','旋前与旋后','摄像头','跟随左右手示范翻转手掌，按节奏点亮舞台。','先让手进入摄像头画面，核对当前手侧。按提示让掌心转向目标方向并保持，等待下一次提示。'],
  hand:['hand-sparkles','星夜 · 点亮灯塔','对指与握放','摄像头','用拇指轻触指定手指，随后跟随提示握拳、松手。','把手掌放在预览框内并露出五指，确认骨架后再开始。保持到圆环填满，随后分开手指。'],
  brain:['brain','航行 · 穿环避障','注意力与头动','脑电头环','观察航道，按画面提示控制方向，穿过光环或避开障碍。','在 HybridBCI 开启在线采集，检查信号并完成校准。根据场景提示左右侧倾，按提示完成制动。'],
  fusion:['layer-group','四季 · 联合挑战','多模态融合','摄像头 + 头环','在多个场景间切换，将抬臂、翻掌、对指和头动配合起来。','先核对摄像头画面与头环信号。每个环节以当前手侧、动作及目标为准，完成后查看分项反馈。']
 };
 let person=null,people=[],seq=0,busy=false,activeFile=null,reader=null,eeg=null;
 const policy='仅用于选择游戏难度，不能替代专业评估。请按照已有康复计划选择动作。';
 function assessment(p){
   const q=p?.quiz;
   return `<div class="assess-block"><div class="crest">${icon(q?'circle-check':'clipboard-list')}</div><div class="grow"><h3>${!q?'训练前自评 · 10 题':q.game?'游戏等级 · '+q.level:'请暂停训练'}</h3>
     <p>${!q?'按平时表现回答，无需现场尝试动作。完成后查看推荐游戏。':q.game?'推荐 '+titles[q.game]+'　·　'+q.score+' / 40 分　·　'+local(q.created):'您报告了明显肩部不适，请先咨询康复专业人员。'}</p>
     <small>${policy}</small></div>${btn('openAssess()',q?'重新自评':'开始自评',q?'rotate':'clipboard-check',!!q)}</div>`;
 }
 function renderGames(p){
   const q=p?.quiz;
   $('starter').innerHTML=assessment(p);
   $('pre-check').hidden=!q?.game;
   $('game-list').innerHTML=Object.entries(games).map(([key,[ico,scene,target,device,desc,rule]],i)=>{
     const rec=key===q?.game;
     return `<article class="card tile ${rec?'rec':''}" style="--tone:${colors[i]}">
       <div class="row"><div class="crest">${icon(ico)}</div><div class="grow"><h3>${titles[key]}</h3><small>${scene}</small></div><span class="badge">${rec?'★ 推荐':q?.game?'可选择':!q?'待自评':'暂缓'}</span></div>
       <p>${desc}</p><div class="needs">${icon('crosshairs')}${target}<span>${icon(device==='脑电头环'?'headphones':'video')}${device}</span></div>
       <details><summary>${icon('circle-info')} 查看玩法与规则</summary><p>${rule}</p></details>
       <button class="btn btn-${rec?'primary':'outline'}" ${!q?.game?'disabled':''} onclick="launchGame('${key}')">${icon(q?.game?'play':'lock')}${!q?'自评后开启':q.game?'开始训练':'暂缓训练'}</button></article>`;
   }).join('');
 }
 function profile(p){
   const linked=currentUser.role==='patient';
   return card('我的档案','id-card',`<form id="personal" onsubmit="event.preventDefault();portal.save(this,'profile')">
     <div class="fields">${field('name','姓名','text',p.name||p.username,'maxlength="40"')}${options('sex','性别',[['男','男'],['女','女']],p.sex)}${field('age','年龄','number',p.age,'min="0" max="120"')}${field('onset','发病日期','date',p.onset,'max="'+day()+'"')}${field('diagnosis','已有诊断','text',p.diagnosis,'maxlength="120"')}${linked?field('doctor','关联医生账号','text',p.doctor,'placeholder="选填，留空解除关联"'):''}</div>
     <p class="hint">${linked?'填写并保存即授权这位本机医生查看档案、自评和训练记录并登记就诊。请核对账号，清空后保存可解除授权。':'陪同人员账号仅显示本账号记录。'}</p>
     <button class="btn btn-primary">${icon('floppy-disk')}保存档案</button></form>`);
 }
 function visitForm(p){
   return `<details class="card panel" ${p.visit?'':'open'}><summary>${icon('calendar-plus')} 登记就诊与康复评估</summary>
   <form id="visit" onsubmit="event.preventDefault();portal.save(this,'visit')">
    <div class="fields">${field('day','就诊日期','date',day(),'required max="'+day()+'"')}${stage('arm','Brunnstrom · 上肢')}${stage('hand','Brunnstrom · 手')}${field('fma','FMA-UE 运动分','number','','min="0" max="66" placeholder="0–66，选填"')}</div>
    <div class="fields">${field('due','下次复诊日期（选填）','date')}<label>恢复情况与建议<textarea rows="2" name="notes" maxlength="500" placeholder="可记录本次观察、训练内容和复诊建议。未评估项目请留空。"></textarea></label></div>
    <button class="btn btn-primary">${icon('check')}保存本次就诊</button></form></details>`;
 }
 function visitList(p){
   return card('就诊与恢复记录','calendar-days',p.visits.length?dataTable(['日期','医生','上肢 / 手','FMA-UE','恢复情况与建议','下次复诊'],p.visits.map(v=>`<tr><td>${v.day}</td><td>${html(v.author)}</td><td>${roman(v.arm)} / ${roman(v.hand)}</td><td>${n(v.fma)}</td><td class="long">${html(v.notes)||'—'}</td><td>${v.due||'—'}</td></tr>`)):empty('尚无医生登记的就诊记录'));
 }
 function performancePlots(p){
   const series={
     arm:['抬臂峰值角度（°）',['左臂','leftArm'],['右臂','rightArm']],
     forearm:['旋前旋后正确次数',['左旋前','leftPronation'],['右旋前','rightPronation'],['左旋后','leftSupination'],['右旋后','rightSupination']],
     hand:['对指游戏得分峰值',['左手','leftHand'],['右手','rightHand']],
     brain:['头环注意力读数',['场均值','attention']],
     fusion:['多模态训练',['有有效采样的环节数','steps']]
   };
   const plots=Object.keys(series).map(k=>{
     const rows=p.performance.filter(r=>r.game===k).slice(-12);
     if(!rows.length)return '';
     const [label,...cols]=series[k];
     const plot=line(label,rows.map(r=>local(r.started_at).slice(5,10)),cols.map(([t,key],j)=>[t,colors[j],rows.map(r=>r[key])]));
     return card(titles[k]+' · '+label,games[k][0],plot);
   }).join('');
   return plots?'<p class="hint">分项表现仅统计最近 60 场含有效信号的训练，每项最多显示 12 场。练习与无效信号已排除，游戏分数仅供同项对照。</p><div class="panels">'+plots+'</div>':'';
 }
 function graphs(p){
   return '<div class="card panel filterbar"><div class="row"><b>'+icon('filter')+' 训练项目</b><div class="row filters">'+['all',...Object.keys(games)].map(k=>`<button type="button" data-game="${k}" aria-pressed="${k==='all'}" onclick="portal.filterGame(this)">${titles[k]||'全部'}</button>`).join('')+'</div></div></div><div class="charts">'+graphContent(p)+'</div>';
 }
 function filterGame(button){
    const k=button.dataset.game,bar=button.closest('.filterbar');
    for(const b of bar.querySelectorAll('[data-game]'))b.setAttribute('aria-pressed',String(b===button));
    const byGame=r=>k==='all'||r.game===k;
    bar.nextElementSibling.innerHTML=graphContent({...person,history:person.history.filter(byGame),performance:person.performance.filter(byGame)},k);
 }
 function graphContent(p,key='all'){
   const hist=p.history, clinical=p.visits.filter(v=>v.fma!=null).reverse(),quiz=p.quizzes.slice(0,12).reverse();
   const trend=clinical.length?clinical.slice(-12):quiz,metric=clinical.length?'fma':'score';
   const counts=Object.keys(games).map(k=>hist.filter(s=>s.game===k).length);
   let sum=0;
   const slices=counts.map((v,i)=>{const a=sum;sum+=v*100/Math.max(1,hist.length);return colors[i]+' '+a+'% '+sum+'%'}).join(',');
   const dates=Array.from({length:7},(_,i)=>{let d=new Date();d.setDate(d.getDate()-6+i);return d.toLocaleDateString('sv-SE')});
   const days=dates.map(d=>hist.filter(h=>local(h.started_at).startsWith(d)).length);
   const valid=hist.filter(s=>s.valid_count>0).length;
   const last=hist[0];
   const label=clinical.length?'FMA-UE 运动分 · 医生记录':'游戏自评得分 · 满分 40';
   const symptom=hist.filter(r=>r.pain_after!=null||r.fatigue_after!=null).slice(0,12).reverse();
   const plot=(arr,label,key,max,c)=>line(label,arr.map(r=>(r.day||local(r.created)).slice(5,10)),[[label,c,arr.map(r=>r[key])]],max);
   return stats([['有采样场次',hist.length],['含有效信号的场次',valid],['近 7 天训练场次',days.reduce((a,b)=>a+b,0)],['最近训练',last?local(last.started_at).slice(0,10):'—']])+
   `<div class="panels">${card('变化曲线','chart-line',trend.length?plot(trend,label,metric,clinical.length?66:40,colors[0])+ '<small>最近 12 次记录 · '+(clinical.length?'按就诊日期排列':'游戏自评不代表临床分期')+'</small>':empty('完成自评或登记评估后显示趋势'))}
   ${card('近 7 天训练场次 · '+days.filter(v=>v>0).length+' 天有记录','chart-column','<div class="bars">'+days.map((v,i)=>`<div><b>${v}</b><span style="height:${Math.max(2,v/Math.max(1,...days)*126)}px"></span><small>${dates[i].slice(5)}</small></div>`).join('')+'</div>')}
   ${card(key==='all'?'五项训练占比':titles[key]+' · 场次','chart-pie',`<div class="donut-wrap"><div class="donut" style="background:${hist.length?'conic-gradient('+slices+')':'#edf2f7'}"><b>${hist.length} 场</b></div><div class="grow">${Object.keys(games).map((k,i)=>`<div class="keyrow"><i style="background:${colors[i]}"></i>${titles[k]}<b>${counts[i]}</b></div>`).join('')}</div></div>`)}
   ${card('训练后感受','heart-pulse',symptom.length?line('疼痛与疲劳',symptom.map(v=>local(v.started_at).slice(5,10)),[['疼痛',colors[2],symptom.map(v=>v.pain_after)],['疲劳',colors[3],symptom.map(v=>v.fatigue_after)]],10):empty('退出游戏后，在康复训练页记录疼痛和疲劳即可查看'))}</div>
   <p class="hint">每次启动并收到采样计为一场，含准备和练习。就诊和自评记录按个人展示。有效信号不代表动作达标。缺失的评估值不按零分计算。</p>`+
   performancePlots(p)+card('训练明细 · 最近 60 场','gamepad',hist.length?dataTable(['时间','训练项目','状态','信号有效 / 采样','疼痛 前→后','疲劳 前→后'],hist.slice(0,60).map(v=>`<tr><td>${local(v.started_at)}</td><td>${titles[v.game]}</td><td>${states[v.state]}</td><td>${v.valid_count} / ${v.sample_count}</td><td>${n(v.pain_before)} → ${n(v.pain_after)}</td><td>${n(v.fatigue_before)} → ${n(v.fatigue_after)}</td></tr>`)):empty('暂无训练数据'))+
   (quiz.length?card('游戏自评记录','clipboard-list',dataTable(['时间','得分','游戏等级','推荐项目'],p.quizzes.map(q=>`<tr><td>${local(q.created)}</td><td>${q.score} / 40</td><td>${q.level}</td><td>${titles[q.game]||'暂缓训练'}</td></tr>`))):'');
 }

 // Assessment result, separate from the reusable assessment form.
 function closeLevel(recommend=false){
   const dialog=$('level-result');
   if(dialog.open)dialog.close();
   dialog.replaceChildren();
   if(recommend){
     const target=document.querySelector('#game-list .tile.rec');
     target?.querySelector('summary')?.focus({preventScroll:true});
     target?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
   }
 }
 function showLevel(q){
   const dialog=$('level-result'),ok=Boolean(q.game);
   dialog.classList.toggle('paused',!ok);
   dialog.innerHTML=`<div class="result-content">
     <button type="button" class="result-close" aria-label="关闭结果" onclick="portal.closeLevel()">${icon('xmark')}</button>
     <div class="result-crest" aria-hidden="true">${ok?'🎉':icon('circle-pause')}</div>
     <p class="result-label">10 题自评已完成</p>
     <h2 id="level-title"><small>本次游戏等级</small><strong>${html(q.level)}</strong></h2>
     <div class="result-score">自评得分　<b>${q.score}</b> / 40</div>
     <div id="level-desc">${ok?`${icon(games[q.game][0])} 推荐游戏　<b>${titles[q.game]}</b>`:'<b>请暂停训练</b><br>您报告了明显肩部不适，请先咨询康复专业人员。'}</div>
     <p class="result-note">游戏等级仅用于选择游戏，不代表临床分期。</p>
     <button type="button" autofocus class="btn btn-primary" onclick="portal.closeLevel(${ok})">${ok?'查看推荐游戏 '+icon('arrow-down'):'我知道了'}</button>
   </div><div class="streamers" aria-hidden="true"></div>`;
   dialog.oncancel=ev=>{ev.preventDefault();closeLevel()};
   dialog.showModal();
   if(!ok||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const box=dialog.querySelector('.streamers');
   for(let i=0;i<64;i++){
     const s=document.createElement('i'),side=i%2?1:-1;
     const x=side*(96+Math.random()*220),y=110+Math.random()*180;
     s.style.background=['#ffbb3f','#08b5a7','#5877e8','#ee7891','#855ad7'][i%5];
     box.appendChild(s);
     const spin=(Math.random()+.5)*side*360;
     const flight=s.animate([
       {transform:'translate(0,0) rotate(0)',opacity:0},
       {transform:`translate(${x*.35}px,${-y*.67}px) rotate(${spin*.3}deg)`,offset:.15,opacity:1},
       {transform:`translate(${x*.78}px,${-y}px) rotate(${spin}deg)`,offset:.37,opacity:1},
       {transform:`translate(${x}px,${-y*.68}px) rotate(${spin*1.6}deg)`,offset:.62,opacity:.92},
       {transform:`translate(${x*1.14}px,220px) rotate(${spin*2.7}deg)`,opacity:0}
     ],{duration:1700+Math.random()*900,delay:Math.random()*350});
     flight.onfinish=()=>s.remove();
   }
 }

 // No patient IDs or demo records are passed into the clinical workflow.
 let samples=[];
 const sampleNotice=`<div class="sample-notice">${icon('flask')} 原 APP 示例档案　·　训练记录为模拟数据，仅供演示，不计入患者中心。</div>`;
 const lastSession=p=>p.sessions.at(-1);
 const toneFor=p=>colors[Object.keys(games).indexOf(p.game)];
 const sampleResult=(p,s)=>`${html(p.metric)} ${s.success} / ${p.total} ${html(p.unit)}`;
 async function openDemo(){
   if(!doc())return;
   const token=++seq,view=$('view-demo');
   view.textContent='正在读取演示档案…';
   try{
     const data=await call('demo');
     if(!doc()||token!==seq)return;
     samples=data;
     view.innerHTML=`<div class="vh"><h2>演示档案<span class="vh-sub">8 位示例患者 · 5 款游戏</span></h2>${tag('只读')}</div>${sampleNotice}
       <article class="card panel">
         <div class="row sample-tools"><h3 class="grow">${icon('clock-rotate-left')} 最近训练</h3>
         <input type="search" placeholder="搜索姓名或编号" aria-label="搜索演示档案" id="demo-search" oninput="portal.renderDemo()">
         <select id="demo-game" aria-label="筛选演示游戏" onchange="portal.renderDemo()"><option value="">全部游戏</option>${Object.keys(games).map(k=>`<option value="${k}">${titles[k]}</option>`).join('')}</select></div>
         <p id="demo-count" aria-live="polite"></p><div id="demo-rows"></div>
       </article>`;
     renderDemo();
   }catch(e){if(token===seq)view.textContent=e.message}
 }
 function renderDemo(){
   if(!doc())return;
   const key=$('demo-search').value.trim(),game=$('demo-game').value;
   const rows=samples.filter(p=>(!game||p.game===game)&&(p.name.includes(key)||p.id.includes(key)));
   $('demo-count').textContent=`共 ${rows.length} 位 · ${rows.reduce((n,p)=>n+p.sessions.length,0)} 场模拟训练，每人显示最近一场。点击查看个人记录。`;
   $('demo-rows').innerHTML=rows.map(p=>{
     const s=lastSession(p);
     return `<button type="button" class="sample-row" style="--tone:${toneFor(p)}" onclick="portal.showCase(${samples.indexOf(p)})">
       <time>${html(s.time.slice(0,10))}<small>${html(s.time.slice(11))}</small></time>
       <span class="sample-who"><b>${html(p.name)}</b><small>${html(p.id)}</small></span>
       <span class="sample-task"><b>${icon(games[p.game][0])} ${titles[p.game]}</b><small>${sampleResult(p,s)}</small></span>
       <span class="sample-level">${html(p.level)}</span><span>${s.minutes} 分钟</span>${icon('chevron-right')}</button>`;
   }).join('')||empty('没有匹配的演示档案，请换个姓名、编号或游戏。');
 }
 function showCase(index){
   if(!doc())return;
   const view=$('view-demo'),panel=view.querySelector('article'),p=samples[index];
   if(!p){
     view.querySelector('.sample-detail')?.remove();panel.hidden=false;
     $('main').scrollTop=Number(panel.dataset.scroll||0);
     panel.querySelectorAll('.sample-row')[Number(panel.dataset.row)]?.focus({preventScroll:true});return;
   }
   panel.dataset.scroll=$('main').scrollTop;
   panel.dataset.row=[...panel.querySelectorAll('.sample-row')].indexOf(document.activeElement);
   panel.hidden=true;
   const sessions=p.sessions,last=lastSession(p),color=toneFor(p);
   const changes=line(html(p.metric),sessions.map(s=>s.time.slice(5,10)),[[html(p.metric)+'（'+html(p.unit)+'）',color,sessions.map(s=>s.success)]],p.total);
   const about=`<div class="sample-bio"><span class="face" style="background:${color}">${html(p.name[0])}</span><div class="grow"><b>${html(p.name)}</b>　${html(p.gender)} · ${p.age} 岁　${html(p.id)}<small>${html(p.diagnosis)}　·　首次就诊 ${html(p.firstVisit||'未记录')}</small></div>${btn('portal.showCase()','全部演示档案','arrow-left',true)}</div>`;
   panel.insertAdjacentHTML('afterend',`<div class="sample-detail"><div class="card panel">${about}</div>`+
      stats([['Brunnstrom 分期',p.brunnstrom+' 期'],['原游戏等级',p.level],['模拟场次',sessions.length],['累计分钟',sessions.reduce((n,s)=>n+s.minutes,0)]])+
      '<div class="panels">'+card(titles[p.game]+' · 模拟趋势',games[p.game][0],changes)+
      card('训练明细','list',dataTable(['日期与时间','时长','成功 / 目标'],sessions.slice().reverse().map(s=>`<tr><td>${html(s.time)}</td><td>${s.minutes} 分钟</td><td>${s.success} / ${p.total} ${html(p.unit)}</td></tr>`))+
        `<p>最近一场 · ${sampleResult(p,last)}</p>`)+'</div></div>');
   $('main').scrollTop=0;
   view.querySelector('.sample-bio button').focus({preventScroll:true});
 }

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
