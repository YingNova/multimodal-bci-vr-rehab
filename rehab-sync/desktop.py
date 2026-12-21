"""Patch only the known 2.14 desktop copy. Fail on incompatible original layouts."""
import json,os,re,sys
from pathlib import Path

CARDS=[
    ('arm','大臂时钟','fa-clock','#127b99','抬臂角度、目标保持、躯干侧倾及尝试结果。'),
    ('forearm','前臂旋前旋后','fa-rotate','#198363','左右手旋转方向、正确、错误和未识别次数。'),
    ('hand','对指康复','fa-hand','#986223','目标手指、对指距离，以及对指、抓握和释放表现。'),
    ('brain','脑机注意力 + 头动康复','fa-brain','#6350a4','头环连接、注意力、头倾角度和制动反应。'),
    ('fusion','多模态融合康复','fa-layer-group','#246abd','按环节记录轮次、动作表现和头环信号。')
]
PLATFORM=Path(os.environ.get('KY_PLATFORM_EXE') or 'HNNKTechPlatform.exe').expanduser()
def build(root,source,out):
    src=source/'resources/app'
    def read(file): return file.read_text(encoding='utf-8-sig')
    def write(rel,body): (out/rel).write_text(body,encoding='utf-8')
    def patch(lines,changes):
        for start,end,content in sorted(changes,reverse=True):
            lines[start-1:end]=[content]
        return '\n'.join(lines)+'\n'
    main=read(src/'main.js').splitlines()
    assert 'launch-game' in main[185] and 'open-game-folder' in main[319]
    config='  platformExe: '+json.dumps(str(PLATFORM))+''',
  platformName:'HybridBCI', gameExe:'games/forearm/BilibiliChangjingStudy.exe',
  gameExeIntermediate:'games/arm/SkyClock Arm Rehab.exe', gameExeAdvanced:'games/brain/BrainRehab2.exe',
  gameExeFine:'games/hand/HandsRehab2.exe', gameExeFallback:'',autoCopyAccount:false,'''
    launch="""ipcMain.handle('launch-game', async (event) => {
  if(!win || event.sender!==win.webContents || event.senderFrame.url!==trustedPage) return unavailable;
  const p=resolveExe(loadConfig().platformExe);
  if(!p||!fs.existsSync(p)) return {ok:false,message:'请在设置中选择本机 HybridBCI 主程序。'};
  const error=await shell.openPath(p);
  return {ok:!error,message:error||'已请求启动 HybridBCI，请在平台内确认连接。'};
});"""
    maintext=patch(main,[(16,26,config),(186,319,launch),(434,434,"""if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{ if(win){if(win.isMinimized())win.restore();win.focus()} });
  app.whenReady().then(createWindow);
}""")])
    write('main.js',maintext+read(root/'desktop-main.js').replace('PYTHON_EXE',json.dumps(sys.executable)))
    bridge=read(src/'preload.js')
    head="contextBridge.exposeInMainWorld('kangyouDesktop', {"
    assert head in bridge
    write('preload.js',bridge.replace(head,head+"\n  rehab:(op,data)=>ipcRenderer.invoke('rehab',op,data),"))
    opts='<option value="">未评估</option>'+''.join(f'<option value="{i}">{n} 期</option>' for i,n in enumerate('Ⅰ Ⅱ Ⅲ Ⅳ Ⅴ Ⅵ'.split(),1))
    cards=''.join(f"""<div class="card ky-game" style="--ky:{color}">
      <h3><i class="fas {icon}"></i> {title}</h3><p>{desc}</p>
      <button class="btn btn-primary" onclick="launchGame('{key}')">开始训练</button></div>"""
      for key,title,icon,color,desc in CARDS)
    view=read(root/'training.html').replace('STAGE_OPTIONS',opts).replace('GAME_CARDS',cards)
    html=read(src/'app/index.html').splitlines()
    for n,token in [(315,'lform-login'),(434,'view-training'),(495,'</section>'),(749,'ROLE_META'),
            (893,'function enterApp'),(1202,'renderSelfAdvice'),(1318,'assessmentQuestions'),(1882,'</script>')]:
        assert token in html[n-1],(n,token)
    for i in range(374,378):
        html[i-1]=re.sub(r'(id="st\d">).*?(</div><div class="stat-label">).*?</div>',r'\1—\2读取中</div>',html[i-1])
    for i,label in enumerate(['有采样的场次','累计采样','信号有效采样','FMA-UE 运动分'],419):
        html[i-1]=f'<div class="eeg-stat" style="padding:0"><div class="es-val">—</div><div class="es-lbl">{label}</div></div>'
    result=patch(html,[
        (309,309,'<p>脑卒中上肢康复 · MySQL 联机版</p>'),
        (315,315,html[314]+'<p id="login-hint" style="color:#157365;font-size:13px;margin:0 0 10px"></p>'),
        (318,318,'<div class="role-row" style="display:none">'),
        (325,325,'<p class="login-hint">使用已注册的用户名和密码登录。系统按账号识别角色。</p>'),
        (428,428,''),(502,502,'<h3>近期评估记录 · 演示资料</h3>'),(434,495,view),
        (514,514,'<div class="vh"><h2>统计演示<span class="vh-sub">样例档案 · 个人记录请见康复训练</span></h2></div>'),
        (532,532,'<div class="vh"><h2>脑电分析<span class="vh-sub">演示或导入文件 · 独立于训练采样</span></h2></div>'),
        (596,597,'<p style="margin-bottom:15px">联机版使用内置的五款游戏，在康复训练页启动后自动记录。</p>'),
        (598,598,re.sub('value="[^"]*"','value=""',html[597])),
        (599,601,''),(627,629,'<dt>版本</dt><dd>2.14 · MySQL 联机版</dd>'),(720,720,''),(725,748,''),
        (750,759,"function getLinkedPatient(){return currentUser?.name||null}"),
        (783,807,'const trainingRecords=[];\nfunction getVisibleRecords(){return []}'),
        (848,892,read(root/'rehab-ui.js')+'\n'+read(root/'review-ui.js')),
        (897,897,"  $ky('tb-user').textContent='当前用户 · '+currentUser.username+' · '+rm.short;"),
        (918,918,"  $ky('patient-sub').textContent='演示档案 · 与真实训练记录分开';"),
        (933,972,"""function applyRoleDashboard(){
  $ky('sb-scale').style.display=['doctor','admin'].includes(currentUser.role)?'':'none';
  $ky('sb-data').style.display=currentUser.role==='admin'?'':'none';
  $ky('sb-data').textContent='统计演示';
  document.querySelectorAll('#view-dashboard .stat-num,#patient-self .es-val').forEach(el=>el.textContent='—');
  $ky('post-form').hidden=true;
  $ky('sync-health').textContent='正在检查连接';
}"""),
        (973,973,"""function doLogout(){
  rpc('logout').catch(()=>{}); latestSession=null; initializedFor='';
  $ky('session-form').reset(); $ky('post-form').reset();"""),
        (978,978,"  $ky('login-username').value=''; $ky('login-hint').textContent='已退出。请使用已注册账号登录。';"),
        (1202,1316,"""async function launchPlatform(){
  try {
    const r=await window.kangyouDesktop.launchGame({level:'platform'});
    showToast(r.message,r.ok?'ok':'err');
  }catch(e){showToast('请检查平台安装路径。','err')}
}
function closeLaunchModal(){closeModal('launch-modal')}"""),
        (1362,1375,"function submitAssess(){cancelAssess();showToast('自评仅作参考，临床分期请按原评估记录填写。','info')}"),
        (1657,1660,"  appendMsg('ai','当前为演示助手，未连接个人训练记录。实际记录请在康复训练页查看。');"),
        (1722,1730,"  return {source:'演示助手，未连接个人数据'};"),
        (1709,1709,"  appendMsg('ai','【演示内容 · 不代表个人评估】\\n'+replyText);"),
        (1803,1803,''),(1807,1812,''),(1819,1819,''),(1828,1828,''),
        (1835,1835,''),(1839,1849,''),(1854,1855,''),
        (1867,1880,"  pickRole('patient'); pickRegRole('patient');")
    ]).replace('初级 / 中级 / 高级 / 精细 · 四关可选','五项训练 · 选择动作').replace('选择训练关卡','选择训练项目').replace('2-20位字符','2–64 位文字或数字').replace('用于找回密码','请输入联系邮箱').replace('路径 · 账号 · AI Agent','平台路径 · AI Agent')
    result=result.replace("(currentUser && currentUser.role === 'patient' ? (currentUser.name || '当前患者') : '演示数据集（默认视角）')","'演示数据集'")
    write('app/index.html',result)
    guide=root/'README.md'
    if guide.exists():
        write('启动说明.md',read(guide))
        (out.parent.parent/'使用说明.txt').write_text(read(guide),encoding='utf-8-sig')
