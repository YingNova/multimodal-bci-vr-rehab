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
