const PROVIDER_PRESETS = {
  glm:      { baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4.6' },
  deepseek: { baseUrl: 'https://api.deepseek.com/v1',          model: 'deepseek-chat' },
  kimi:     { baseUrl: 'https://api.moonshot.cn/v1',           model: 'moonshot-v1-8k' },
  openai:   { baseUrl: 'https://api.openai.com/v1',            model: 'gpt-4o-mini' },
  claude:   { baseUrl: 'https://api.anthropic.com',            model: 'claude-sonnet-4-20250514' },
  codex:    { baseUrl: 'https://api.openai.com/v1',            model: 'codex-mini-latest' }
};
const PROVIDER_NAMES = { glm: 'GLM', deepseek: 'DeepSeek', kimi: 'Kimi', openai: 'OpenAI', claude: 'Claude', codex: 'Codex' };
function updateAgentModeUI() {
  const mode = document.getElementById('set-agent-mode').value;
  document.getElementById('agent-online-cfg').classList.toggle('hidden', mode !== 'online');
}
function onProviderChange() {
  const p = PROVIDER_PRESETS[document.getElementById('set-provider').value] || PROVIDER_PRESETS.glm;
  document.getElementById('set-baseurl').value = p.baseUrl;
  document.getElementById('set-model').value = p.model;
}
function appendMsg(role, text) {
  const box = document.getElementById('chat-box');
  const div = document.createElement('div');
  div.className = 'msg msg-' + role;
  div.innerHTML = '<div class="msg-ava"><i class="fas ' + (role === 'ai' ? 'fa-robot' : 'fa-user') + '"></i></div><div class="msg-bubble"></div>';
  div.querySelector('.msg-bubble').textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  return div;
}
function appendTyping() {
  const box = document.getElementById('chat-box');
  const div = document.createElement('div');
  div.className = 'msg msg-ai'; div.id = 'typing-msg';
  div.innerHTML = '<div class="msg-ava"><i class="fas fa-robot"></i></div><div class="msg-bubble"><span class="typing"><span></span><span></span><span></span></span></div>';
  box.appendChild(div); box.scrollTop = box.scrollHeight;
}
function removeTyping() { const t = document.getElementById('typing-msg'); if (t) t.remove(); }
function sendChat() {
  const input = document.getElementById('agent-input');
  const text = input.value.trim();
  if (!text || chatBusy) return;
  input.value = '';
  askAgent(text);
}
let agent=null;
function resetAgent(){
  agent=null;chatBusy=false;$ky('set-apikey').value='';$ky('set-agent-mode').value='offline';
  updateAgentModeUI();onProviderChange();
}
function agentWelcome(){
  resetAgent();
  $ky('agent-mode').textContent='本机助手';
  appendMsg('ai','可以帮您查看当前脑电文件的频段均值、回顾本周训练场次，或说明游戏自评规则。患者记录只在本机查询。');
}
function applyAgent(){
 const mode=$ky('set-agent-mode').value;
 const config={mode,provider:$ky('set-provider').value,apiKey:$ky('set-apikey').value.trim(),model:$ky('set-model').value.trim(),baseUrl:$ky('set-baseurl').value.trim()};
 if(mode==='online'&&(!config.apiKey||!config.baseUrl.startsWith('https://')))return showToast('请填写本次使用的密钥和 HTTPS 地址。','err');
 agent=mode==='online'?config:null;
 if(!agent)$ky('set-apikey').value='';
 $ky('agent-mode').textContent=agent?'在线 · '+PROVIDER_NAMES[config.provider]+' · 仅发送输入内容':'本机助手';
 showToast('已应用本次登录的助手设置','ok');
}
async function askAgent(text){
 if(chatBusy||!currentUser)return;
 const user=currentUser;
 chatBusy=true;appendMsg('user',text);appendTyping();
 try{
   let answer;
   if(text==='分析最新脑电数据'||(!agent&&/脑电|频段|SMR|BDF|EDF/i.test(text)))answer=portal.summary();
   else if(text==='生成本周康复报告'||(!agent&&/报告|本周|记录/.test(text))){
     if(user.role==='doctor')answer='请从患者中心选择已授权的患者，查看就诊记录、康复进度与训练明细。';
     else {
       const p=await rpc('care',{action:'detail'}),date=new Date();
       date.setHours(0,0,0,0);date.setDate(date.getDate()-(date.getDay()+6)%7);
       const week=p.history.filter(r=>new Date(r.started_at.replace(' ','T')+'Z')>=date);
       answer='本周有采样的训练 '+week.length+' 场，其中 '+week.filter(r=>r.valid_count>0).length+' 场含有效信号。'+Object.entries(titles).map(([key,name])=>name+' '+week.filter(r=>r.game===key).length+' 场').join('，')+'。';
     }
   }else if(text==='解读评估问卷'||(!agent&&/问卷|等级|自评/.test(text)))answer='10 题根据平时活动情况给出游戏等级。可在我的档案重新自评。Brunnstrom 上肢和手分期在档案中单独记录。';
   else if(agent&&text!=='训练方案建议'){
     const r=await window.kangyouDesktop.agentChat({question:text,agent});answer=r.text||'本次请求未成功，请检查应用设置。';
   }else answer='请结合康复专业人员的评估选择游戏。患者先在康复训练完成自评，点击游戏卡片的「查看玩法与规则」了解动作及设备要求。';
   if(currentUser===user){removeTyping();appendMsg('ai',answer)}
 }catch(e){if(currentUser===user){removeTyping();appendMsg('ai','暂时无法读取，请稍后再试。')}}
 finally{if(currentUser===user)chatBusy=false}
}
// Verify an existing local 2.14 account before creating its password-hashed login.
async function useLegacyAccount(username,password,register){
 let users;
 try{users=JSON.parse(localStorage.getItem('ky_users_db')||'{}')}catch{return}
 const norm=s=>String(s).normalize('NFKC').toLowerCase();
 for(const [pool,role] of Object.entries({patients:'patient',doctors:'doctor',caregivers:'caregiver'})){
   const u=users?.[pool]?.find?.(v=>norm(v.username)===norm(username));
   if(!u)continue;
   if(register)throw Error('该账号已在原 APP 注册，请直接登录。');
   if((await rpc('exists',{username})).exists)return;
   if(u.password!==password)throw Error('请使用原 APP 的账号和密码。');
   await rpc('register',{username,password,role});return;
 }
}