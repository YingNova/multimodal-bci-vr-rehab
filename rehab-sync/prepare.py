"""Build a separate, reproducible local edition without changing the source packages."""
import json, os, sys, shutil, subprocess
from pathlib import Path
ROOT = Path(__file__).resolve().parent
SOURCE = Path(os.environ.get('KY_APP_SOURCE') or ROOT/'inputs'/'app').expanduser()
GAME_SOURCE = Path(os.environ.get('KY_GAMES_SOURCE') or ROOT/'inputs'/'games').expanduser()
RELEASE = ROOT / 'Release'
APP = RELEASE / 'resources' / 'app'
UNITY = Path(os.environ.get('KY_UNITY_DATA') or Path(os.environ.get('ProgramFiles', 'C:/Program Files')) /
             'Unity/Hub/Editor/2022.3.62f2c1/Editor/Data').expanduser()
GAMES = {
    'arm': 'Arm/SkyClock Arm Rehab.exe',
    'forearm': 'XuanQianXuanHou/BilibiliChangjingStudy.exe',
    'hand': 'Finger/HandsRehab2.exe',
    'brain': 'brain/BrainOnly/BrainRehab2.exe',
    'fusion': 'brain/MultimodalBCI/SpringRehab.exe'
}

def copy():
    shutil.copytree(SOURCE, RELEASE, dirs_exist_ok=True, ignore=shutil.ignore_patterns('games', 'config.json','*.bat','*.zip','使用说明.txt','启动说明.md'))
    for key, rel in GAMES.items():
        src = GAME_SOURCE / rel
        shutil.copytree(src.parent, APP / 'games' / key, dirs_exist_ok=True)

def compile_sensors():
    shutil.copy2(APP/'games/hand/HandsRehab2_Data/StreamingAssets/hand_landmarker.bytes',APP/'games/forearm/BilibiliChangjingStudy_Data/StreamingAssets/hand_landmarker.bytes')
    mono = UNITY/'MonoBleedingEdge'
    managed = APP/'games/arm/SkyClock Arm Rehab_Data/Managed'
    cmd = [str(mono/'bin/mono.exe'),str(mono/'lib/mono/4.5/csc.exe'),'-nologo','-target:library','-nostdlib',
           '-out:'+str(ROOT/'RehabSensor.dll')]
    cmd += ['-r:'+str(managed/n) for n in ['mscorlib.dll','System.dll','System.Core.dll','UnityEngine.CoreModule.dll','netstandard.dll']]
    subprocess.run(cmd+[str(ROOT/'RehabSensor.cs')],check=True)
    for k, rel in GAMES.items():
        data = APP/'games'/k/(Path(rel).stem+'_Data')
        shutil.copy2(ROOT/'RehabSensor.dll', data/'Managed/RehabSensor.dll')
        for file in ['ScriptingAssemblies.json','RuntimeInitializeOnLoads.json']:
            path = data/file
            cfg = json.loads(path.read_text('utf-8-sig'))
            if 'names' in cfg:
                if 'RehabSensor.dll' not in cfg['names']:
                    cfg['names'].append('RehabSensor.dll')
                    cfg['types'].append(16)
            else:
                cfg['root'] = [v for v in cfg['root'] if v['assemblyName']!='RehabSensor']
                cfg['root'].append(dict(assemblyName='RehabSensor', nameSpace='Kangyou',className='Sensor',
                    methodName='Boot',loadTypes=1,isUnityClass=True))
            path.write_text(json.dumps(cfg,separators=(',',':')),encoding='utf-8')

if __name__=='__main__':
    if 'copy' in sys.argv: copy()
    if 'sensors' in sys.argv: compile_sensors()
    if 'app' in sys.argv:
        from desktop import build
        build(ROOT,SOURCE,APP)
