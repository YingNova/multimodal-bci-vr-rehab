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
