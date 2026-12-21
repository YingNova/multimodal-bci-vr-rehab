import os, sys, json, time, subprocess, tempfile
from prepare import ROOT, APP, GAMES
def run(key):
    p=APP/'games'/key/GAMES[key].split('/')[-1]
    tmp=ROOT/'checks'/key/str(time.time_ns())
    tmp.mkdir(parents=True)
    logfile=tmp/'player.log'
    child=subprocess.Popen([str(p),'-batchmode','-nographics','-noaudio','-silent-crashes','-logFile',str(logfile)],cwd=p.parent,env=dict(os.environ,KY_GAME=key,KY_EVENT_DIR=str(tmp)),creationflags=subprocess.CREATE_NO_WINDOW)
    try:
        for _ in range(70):
            if child.poll()!=None or len(list(tmp.glob('*.json')))>=5: break
            time.sleep(.2)
    finally:
        if child.poll() is None: child.terminate()
        child.wait(6)
    events=[json.loads(f.read_text('utf8')) for f in sorted(tmp.glob('*.json'))]
    lines=logfile.read_text(errors='replace').splitlines() if logfile.exists() else []
    print(key,'events',len(events),'metrics',list(events[-1]['metrics'])[:10] if events else [], 'errors',[s[:160] for s in lines if any(x in s for x in ('RehabSensor','[RehabSync]','Exception','could not be loaded'))][:5],flush=True)
    return len(events)>=2 and bool(events[-1]['metrics'])
if __name__=='__main__':
    results=[run(k) for k in (sys.argv[1:] or GAMES)]
    sys.exit(0 if all(results) else 1)
