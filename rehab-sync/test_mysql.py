"""Use a fresh disposable database only. No testing against patient tables."""
import contextlib, json, os, secrets, subprocess, sys, tempfile, time
from pathlib import Path
import service as s
from prepare import APP,ROOT
@contextlib.contextmanager
def sandbox_db():
    name='ky_qa_'+secrets.token_hex(8)
    db=s.connect()
    with tempfile.TemporaryDirectory(dir=ROOT) as path:
        with db.cursor() as c:
            c.execute('CREATE DATABASE '+name+' CHARACTER SET utf8mb4')
            original,queue=s.DB_NAME,s.QUEUE
            try:
                s.DB_NAME=name
                s.QUEUE=Path(path)
                s.install()
                s.install()
                yield name
            finally:
                s.DB_NAME=original
                s.QUEUE=queue
                c.execute('DROP DATABASE '+name)
                db.close()

def denied(fn):
    try: fn()
    except s.Feedback: return
    raise AssertionError('Invalid action accepted')

def test():
    desktop=s.Desktop()
    d=dict(username='测试临时甲',password=secrets.token_hex(12),email='qa@example.invalid',role='patient')
    uid=desktop.handle('register',d)['account']
    denied(lambda: desktop.handle('register',d))
    denied(lambda: desktop.handle('login',dict(d,password=secrets.token_hex(16))))
    denied(lambda: desktop.handle('register',dict(d,username='invalid-role',role='admin')))
    assert desktop.handle('exists',d)['exists']
    assert s.Desktop().handle('login',d)['account']==uid
    assert desktop.handle('login',d)['account']==uid
    with s.transaction() as c:
        c.execute('SELECT * FROM rehab_account')
        a=c.fetchone()
        assert c.rowcount==1 and a['password_hash']!=d['password'] and a['last_login_at']
        c.execute('SELECT COUNT(*) n FROM rehab_auth_event')
        assert c.fetchone()['n']==3
    print('OK account persistence, duplicate registration, password hashing, login audit, role validation',flush=True)
    denied(lambda:s.new_session(uid,dict(game='arm',arm=7)))
    denied(lambda:s.new_session(uid,dict(game='arm',hand=5)))
    other=s.authenticate('register',dict(d,username='测试临时乙'))['account']
    for game,exe in s.GAMES.items():
        sid=s.new_session(uid,dict(game=game,hand=3,arm=4,date='2024-01-05',fma=0))
        directory=s.QUEUE/sid
        directory.mkdir()
        filepath=APP/'games'/game/exe
        child=subprocess.Popen([str(filepath),'-batchmode','-nographics','-noaudio','-silent-crashes','-logFile',str(directory/'player.log')],
             cwd=filepath.parent,env=dict(os.environ,KY_GAME=game,KY_EVENT_DIR=str(directory)),creationflags=subprocess.CREATE_NO_WINDOW)
        try:
            for _ in range(90):
                if len(list(directory.glob('*.json')))>=4:break
                time.sleep(.2)
            files=sorted(directory.glob('*.json'))
            assert len(files)>=4,(game,len(files))
            retry=files[1].read_bytes()
            s.drain()
            assert not s.last_error,s.last_error
            first=s.history(uid)['rows'][0]
            assert first['id']==sid and first['sample_count']>=3 and first['metrics'],first
            assert child.poll() is None
            files[1].write_bytes(retry)
            time.sleep(.9)
            s.drain()
            nextrow=s.history(uid)['rows'][0]
            assert first['sample_count']<nextrow['sample_count'],(game,first['sample_count'],nextrow['sample_count'])
            assert not s.history(other)['rows']
            private=s.Desktop()
            private.user=dict(account=other)
            denied(lambda:private.handle('review',dict(id=sid)))
            assert desktop.handle('review',dict(id=sid))['game']==game
            print('LIVE',game,first['sample_count'],'->',nextrow['sample_count'],'metrics',len(nextrow['metrics']),flush=True)
        finally:
            if child.poll() is None: child.terminate()
            child.wait(8)
        s.finish(directory,'interrupted')
        s.drain()
        assert not s.last_error,s.last_error
        with s.transaction() as c:
            c.execute("SELECT COUNT(*) n FROM rehab_sample WHERE session_id=%s AND event_type='sample'",(sid,))
            assert c.fetchone()['n']==s.history(uid)['rows'][0]['sample_count']
        denied(lambda:s.after(other,{'id':sid,'pain':1}))
        s.after(uid,{'id':sid,'pain':0,'fatigue':2})
    assert len(s.history(uid)['rows'])==5
    print('OK five live players, sample replay, patient isolation, assessment and post-session fields',flush=True)
if __name__=='__main__':
    with sandbox_db():test()
