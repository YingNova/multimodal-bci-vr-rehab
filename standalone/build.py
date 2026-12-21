"""Build an isolated Windows x64 distribution using only packaged assets and the CPython standard library."""
import os,sys,shutil,sysconfig,zipfile,json,re,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SRC=ROOT.parent/'rehab-sync'/'Release'
DIST=ROOT/'out'/'App'
APP=DIST/'resources/app'
PY=DIST/'runtime'
SOURCE=SRC/'resources/app'
CRT=Path(os.environ.get('KY_CRT_DIR') or ROOT/'inputs'/'Microsoft.VC143.CRT')
NAME='康游智创单机版.exe'
GAME={'arm':'SkyClock Arm Rehab.exe','brain':'BrainRehab2.exe','hand':'HandsRehab2.exe','forearm':'BilibiliChangjingStudy.exe','fusion':'SpringRehab.exe'}
def copy(p,q):
    q.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(p,q)
def engine():
    if not (CRT/'msvcp140.dll').is_file():
        raise FileNotFoundError('Set KY_CRT_DIR to the x64 Microsoft.VC143.CRT directory')
    for p in SRC.iterdir():
        if p.name=='康游智创.exe':copy(p,DIST/NAME)
        elif p.name in ('LICENSE','LICENSES.chromium.html','version','icudtl.dat','vk_swiftshader_icd.json') or p.suffix in ('.pak','.dll','.bin'):
            copy(p,DIST/p.name)
    shutil.copytree(SRC/'locales',DIST/'locales',dirs_exist_ok=True)
    for key,exe in GAME.items():
        folder=APP/'games'/key
        src=SOURCE/'games'/key
        assert (src/exe).exists()
        shutil.copytree(src,folder,dirs_exist_ok=True,ignore=shutil.ignore_patterns('*.pdb','*.log','*.tmp','*.db','*.sqlite*','*.bdf','*.edf','*.csv','*.zip','*.bak','*.dmp','*.cs','*.csproj','*.sln','.git','*.user','*.xlsx','*.mp4.bak','local_config.json','*.env'))
        for dll in CRT.glob('*.dll'):copy(dll,folder/dll.name)
    copy(SOURCE/'icon.ico',APP/'icon.ico')
    copy(SOURCE/'preload.js',APP/'preload.js')
    shutil.copytree(SOURCE/'app/fa',APP/'app/fa',dirs_exist_ok=True)
    copy(SOURCE/'app/scale-images.js',APP/'app/scale-images.js')
    lib=Path(sys.base_prefix)
    assert sys.version_info[:2]==(3,13)
    for f in ['python.exe','python313.dll','python3.dll','vcruntime140.dll','vcruntime140_1.dll','LICENSE.txt']:
        copy(lib/f,PY/f)
    for item in ['_sqlite3.pyd','sqlite3.dll','_hashlib.pyd','libcrypto-3.dll','_uuid.pyd','unicodedata.pyd','_queue.pyd','_socket.pyd','select.pyd','_bz2.pyd','_lzma.pyd','_wmi.pyd']:
        copy(lib/'DLLs'/item,PY/item)
    (PY/'python313._pth').write_text("python313.zip\n.\n",encoding='ascii')
    with zipfile.ZipFile(PY/'python313.zip','w',zipfile.ZIP_DEFLATED) as z:
        for f in (lib/'Lib').rglob('*.py'):
            rel=f.relative_to(lib/'Lib')
            if any(d in rel.parts for d in ['site-packages','test','tests','tkinter','idlelib','turtledemo','venv','ensurepip','config-3.13','__pycache__','unittest','_pyrepl','lib2to3']):continue
            if f.name in ('sitecustomize.py','usercustomize.py'):continue
            z.write(f,rel.as_posix())
def page():
    lines=(SOURCE/'app/index.html').read_text('utf8').splitlines()
    # The 2.14 training fragment can have a final newline or end at </section>.
    # Keep one blank line before the scale section in both layouts.
    scale=next((i for i,l in enumerate(lines) if 'id="view-scale"' in l),None)
    if scale is None or scale<2 or '康复量表' not in lines[scale-1]:
        raise ValueError('Expected the 2.14 assessment section after the training cards')
    end=scale-1
    while end>0 and not lines[end-1].strip():
        end-=1
    if end==0 or lines[end-1].strip()!='</section>':
        raise ValueError('Unexpected 2.14 training section boundary')
    lines[end:scale-1]=['']
    if len(lines)<1819 or 'MySQL' not in lines[308] or 'function enterApp' not in lines[1020]:
        raise ValueError('Expected the linked desktop 2.14 template')
    def quick(view,icon,title,desc,link):
        return f"""<div class="card quick" onclick="switchView('{view}')"><div class="q-icon" style="background:var(--primary-100);color:var(--primary)"><i class="fas {icon}"></i></div><div class="q-title">{title}</div><div class="q-sub">{desc}</div><div class="q-status">{link}</div></div>"""
    config="""<div class="card">
      <h3><i class="fas fa-database"></i>本机训练记录</h3>
      <p style="line-height:1.8;color:var(--muted)">本机独立保存账号、评估与游戏记录。此版本不与其他电脑、联机版或云端同步。卸载程序会保留记录。请勿分享数据目录。</p>
      <p id="data-folder" style="font-size:12px;overflow-wrap:anywhere;margin:14px 0"></p>
      <button class="btn btn-outline" onclick="window.kangyouDesktop.openGameFolder()">查看数据目录</button>
    </div>"""
    settings="""async function initSettingsUI(){
       const r=await window.kangyouDesktop.getDesktopInfo();
       $ky('set-plat').value=r.configPlatformExe||'';
       $ky('set-plat-state').textContent=r.platformReady?'已配置':'未配置';
       $ky('set-plat-state').className='path-state '+(r.platformReady?'ps-ok':'ps-na');
       $ky('plat-state').textContent=r.platformReady?'已设置 · 请连接头环':'需要时在设置中选择平台';
       $ky('plat-dot').style.background=r.platformReady?'var(--green)':'var(--orange)';
       $ky('data-folder').textContent=r.dataDir;
    }
    async function saveSettings(){
      const r=await window.kangyouDesktop.saveConfig({platformExe:$ky('set-plat').value});
      if(r.ok){showToast('已保存本机平台路径','ok');initSettingsUI()}
      else showToast(r.message||'保存失败','err');
    }"""
    ops=[
      (309,309,'<p>脑卒中上肢康复 · SQLite 单机版</p>'),
      (329,329,'<p class="login-hint" style="margin-bottom:9px">请使用昵称注册。账号和记录只保存在这台电脑。</p>'),
      (356,356,''),(359,359,''),
      (382,382,quick('patient','fa-id-card','我的档案','查看评估和累计有效采样','个人记录')),
      (383,383,quick('settings','fa-gear','单机设置','头环平台路径与本地数据','本机保存')),
      (426,428,'<h3>训练说明</h3><p id="self-advice"></p>'),
      (509,524,''),(567,584,''),(588,588,'<div class="vh"><h2>单机设置<span class="vh-sub">数据仅保存在本机</span></h2></div>'),
      (592,592,'<p style="margin-bottom:15px">五款游戏已内置。需要真实头环输入时，请单独安装 HybridBCI 并选择主程序。摄像头训练无需此项。</p>'),
      (598,615,config),
      (619,620,'<dt>名称</dt><dd>康游智创 · 单机版 1.0</dd><dt>项目</dt><dd>Multimodal BCI-Integrated VR System for Post-Stroke Upper-Limb Rehabilitation</dd>'),
      (719,740,'const patientsData=[];'),
      (788,795,''),(809,812,'  const name=previous?.name;'),(818,821,''),
      (831,831,''),(833,833,''),
      (835,835,"      await rpc('register',{username,password,role:regRole});"),
      (842,845,''),(847,850,''),
      (870,870,"  $ky('self-advice').textContent='请按专业人员建议选择训练内容。游戏得分不能替代临床评估。';"),
      (1032,1032,''),(1040,1048,''),(1056,1056,''),
      (1062,1064,"  $ky('sb-scale').style.display='';"),
      (1089,1089,''),
      (1300,1305,"""async function launchPlatform(){
          const r=await window.kangyouDesktop.launchGame({level:'platform'});
          if(!r.ok)switchView('settings');
          showToast(r.message,r.ok?'ok':'info');
       }"""),
      (1763,1807,settings),
    ]
    for i,j,new in sorted(ops,reverse=True):lines[i-1:j]=[new]
    body='\n'.join(lines)
    body=body.replace('MySQL 联机版','SQLite 单机版').replace('数据库已连接','已连接本地数据库').replace('数据待补传','正在重试保存').replace('同步中 · ','本机记录中 · ').replace(" + ' · 在线'"," + ' · 单机'").replace('选择训练项目','五项训练').replace('演示或导入文件 · 独立于训练采样','演示或导入文件 · 独立于本机训练采样')
    body=body.replace('function getAgentMode() {','function getAgentMode() { return "offline";')
    body=body.replace("function askAgentAnalyze() { switchView('agent'); askAgent('分析最新脑电数据'); }","function askAgentAnalyze(){showToast('单机版只支持本机图表分析。','info')}")
    body=body.replace('优先选择在线','本机离线').replace("function updateAgentModeBadge() {","function updateAgentModeBadge() { return;")
    body=re.sub(r'<button[^>]*onclick="askAgentAnalyze\(\)".*?</button>','',body)
    body=re.sub(r'(?s)const agentPersona = .*?function pickExePath\(inputId\)',"function pickExePath(inputId)",body)
    body=body.replace('async function pickExePath','function pickExePath').replace('function pickExePath(inputId)', 'async function pickExePath(inputId)')
    if 'async function pickExePath' not in body:raise RuntimeError('paths')
    body=body.replace('康游智创 · 脑卒中上肢康复平台','康游智创 · 单机版')
    body=body.replace('</div>\\n  <div class="card"><h3><i class="fas fa-clock-rotate-left">','</div>\n  <div class="card"><h3><i class="fas fa-clock-rotate-left">')
    body=body.replace('康游智创 APP · v2.14.0','康游智创 · 单机版 1.0')
    body=body.replace('minmax(248px,1fr)','minmax(205px,1fr)').replace('训练记录归入当前账号','训练记录归入本机账号')
    body=body.replace('脑机注意力 + 头动康复','注意力与头动康复')
    body=body.replace('近期评估记录 · 演示资料','本机转录的评估 · 最近 60 场').replace('<th>患者</th><th>评估量表</th><th>评分</th><th>结果判定</th><th>评估日期</th><th>操作</th>','<th>原评估日期</th><th>患侧</th><th>上肢分期</th><th>手分期</th><th>FMA-UE 运动分</th>')
    start=body.index("  document.getElementById('assess-tbody').innerHTML = [")
    body=body[:start]+"""  const t=$ky('assess-tbody'),user=currentUser;
  t.replaceChildren();
  rpc('history').then(({rows})=>{
    if(user!==currentUser)return;
    const seen=new Set();
    for(const r of rows){
      if(!r.assessed_on)continue;
      const record=[r.assessed_on,({left:'左侧',right:'右侧',both:'双侧',unknown:'未记录'})[r.affected_side],r.arm_stage,r.hand_stage,r.fma_ue];
      const key=JSON.stringify(record);if(seen.has(key))continue;seen.add(key);
      const tr=t.insertRow();for(const v of record)tr.insertCell().textContent=v??'—';
    }
    if(!seen.size){const td=t.insertRow().insertCell();td.colSpan=5;td.textContent='暂无转录评估。可在进入游戏前填写原评估结果。';}
  }).catch(()=>showToast('暂时无法读取本机评估','err'));
}
"""+body[body.index('function showScale(key)',start):]
    return body
def app():
    APP.mkdir(parents=True,exist_ok=True)
    (APP/'app').mkdir(exist_ok=True)
    (APP/'package.json').write_text(json.dumps(dict(name='kangyou-standalone',productName='康游智创单机版',version='1.0.0',main='main.js'),ensure_ascii=False),encoding='utf8')
    copy(ROOT/'main.js',APP/'main.js')
    copy(ROOT/'service.py',PY/'service.py')
    for f in ['schema.sql','review.sql']:copy(ROOT.parent/'sql'/'sqlite'/f,PY/f)
    html=page()
    (APP/'app/index.html').write_text(html,encoding='utf8')
    for x in [(APP/'main.js').read_text('utf8'),(APP/'preload.js').read_text('utf8'),html.split('<script>')[-1].split('</script>')[0]]:
        subprocess.run(['node','--check'],input=x,encoding='utf8',check=True)
    if (ROOT/'使用说明.txt').exists():copy(ROOT/'使用说明.txt',DIST/'使用说明.txt')
    print('Built',DIST)
if __name__=='__main__':
    if 'engine' in sys.argv:engine()
    app()
