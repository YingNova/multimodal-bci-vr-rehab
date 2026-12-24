"""Local SQLite worker. Private standard IO, no HTTP server, no external database."""
from __future__ import annotations
import clinic
import datetime as dt
import json,os,re,sys,secrets,subprocess,threading,time,unicodedata,uuid,sqlite3,hashlib,hmac,msvcrt
from contextlib import contextmanager
from pathlib import Path
ROOT=Path(__file__).resolve().parent
DATA=Path(sys.argv[1]).resolve()
DATA.mkdir(parents=True,exist_ok=True)
DB=DATA/'training.sqlite3'
QUEUE=DATA/'pending'
GAMES = {'arm':'SkyClock Arm Rehab.exe','forearm':'XuanQianXuanHou.exe','hand':'HandsRehab2.exe',
         'brain':'BrainRehab2.exe','fusion':'SpringRehab.exe'}

class Feedback(Exception): pass

def utc():
    return dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d %H:%M:%S.%f')[:-3]
def connect():
    db=sqlite3.connect(DB,timeout=8,isolation_level=None)
    db.execute('PRAGMA foreign_keys=ON')
    db.row_factory=lambda c,row: {d[0]:v for d,v in zip(c.description,row)}
    db.create_function("utc_now",0,utc)
    return db
@contextmanager
def transaction():
    db=connect()
    try:
        db.execute("BEGIN IMMEDIATE")
        yield db.cursor()
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:db.close()

def install():
    db=connect()
    try:
        if db.execute('PRAGMA user_version').fetchone()['user_version']>1:
            raise Feedback('数据库需要更新版本的单机版软件。')
        db.executescript((ROOT/'schema.sql').read_text('utf8'))
        db.executescript((ROOT/'clinic.sql').read_text('utf8'))
        db.executescript((ROOT/'review.sql').read_text('utf8'))
    finally:db.close()

def digest(password,salt=None):
    salt=salt or secrets.token_hex(16)
    out=hashlib.scrypt(password.encode('utf8'),salt=bytes.fromhex(salt),n=32768,r=8,p=1,maxmem=64*1024*1024,dklen=32)
    return 'scrypt-v1$'+salt+'$'+out.hex()

def number(d,key,low,high):
    v=d.get(key)
    if v is None or v=='': return None
    if type(v)!=int or not low<=v<=high: raise Feedback('评估数据超出范围，请核对。')
    return v

def username(d):
    name=unicodedata.normalize('NFKC',str(d.get('username',''))).strip()
    if not re.fullmatch(r'[\w.@+\-]{2,64}',name): raise Feedback('用户名请使用 2–64 位文字、数字或 . @ + - _。')
    return name


def authenticate(action,d):
    name=username(d)
    key=name.casefold()
    pw=d.get('password')
    if not isinstance(pw,str) or not 1<=len(pw)<=256: raise Feedback('请输入有效密码。')
    with transaction() as c:
        c.execute('SELECT * FROM rehab_account WHERE name_key=?',(key,))
        row=c.fetchone()
        if action=='register':
            if row:raise Feedback('该账号已在本机注册，请直接登录。')
            role=d.get('role','patient')
            if role not in ('patient','doctor','caregiver'):raise Feedback('请选择有效的角色。')
            if len(pw)<6:raise Feedback('密码至少 6 位。')
            uid=uuid.uuid4().hex
            c.execute('INSERT INTO rehab_account(id,username,name_key,password_hash,role,created_at) VALUES(?,?,?,?,?,utc_now())',
                      (uid,name,key,digest(pw),role))
        else:
            if not row or not hmac.compare_digest(digest(pw,row['password_hash'].split('$')[1]),row['password_hash']):
                raise Feedback('本机账号或密码不正确。请使用本机注册的账号。')
            uid,role,name=row['id'],row['role'],row['username']
            c.execute("UPDATE rehab_account SET last_login_at=utc_now() WHERE id=?",(uid,))
        c.execute('INSERT INTO rehab_auth_event(account_id,event_type,occurred_at) VALUES(?,?,utc_now())',(uid,action))
    return dict(username=name,role=role,account=uid)

def new_session(uid,d):
    game=d.get('game')
    if game not in GAMES: raise Feedback('请选择已有游戏。')
    side=d.get('side','unknown')
    assistance=d.get('assistance','unknown')
    if side not in ('left','right','both','unknown') or assistance not in ('unknown','independent','assisted','supported'):
        raise Feedback('请核对患侧与辅助方式。')
    arm,hand,fma=number(d,'arm',1,6),number(d,'hand',1,6),number(d,'fma',0,66)
    date=d.get('date') or None
    if date:
        try:
            date=dt.date.fromisoformat(date)
            if date>dt.date.today(): raise ValueError()
        except (TypeError,ValueError): raise Feedback('请填写有效的评估日期。')
    if not date and any(v is not None for v in (arm,hand,fma)): raise Feedback('录入分期或量表分数时，请填写原评估日期。')
    sid=uuid.uuid4().hex
    with transaction() as c:
        c.execute('''SELECT id FROM rehab_assessment WHERE account_id=? AND affected_side=?
          AND arm_stage IS ? AND hand_stage IS ? AND fma_ue IS ? AND assessed_on IS ? ORDER BY id DESC LIMIT 1''',
          (uid,side,arm,hand,fma,date))
        found=c.fetchone()
        if found: aid=found['id']
        else:
            c.execute('''INSERT INTO rehab_assessment(account_id,affected_side,arm_stage,hand_stage,fma_ue,assessed_on,recorded_at)
              VALUES (?,?,?,?,?,?,utc_now())''',(uid,side,arm,hand,fma,date))
            aid=c.lastrowid
        c.execute('''INSERT INTO rehab_session(id,account_id,assessment_id,game,assistance,pain_before,fatigue_before,started_at,state)
          VALUES (?,?,?,?,?,?,?,utc_now(),'starting')''',
          (sid,uid,aid,game,assistance,number(d,'pain',0,10),number(d,'fatigue',0,10)))
    return sid

def sync_folder(folder):
    pending=sorted(folder.glob('[0-9]'*10+'.json'))[:128]
    outcome=folder/'closed'
    if not pending and not outcome.exists(): return
    sid=folder.name
    processed=[]
    with transaction() as c:
        c.execute('SELECT game,last_seq,state FROM rehab_session WHERE id=?',(sid,))
        run=c.fetchone()
        if not run: raise ValueError("No matching session")
        for path in pending:
            if path.stat().st_size>65536: raise ValueError('Oversized telemetry')
            x=json.loads(path.read_text('utf8'))
            if (x['game']!=run['game'] or x['seq']!=int(path.stem) or x['event'] not in ('ready','sample','exit')
                or not isinstance(x['metrics'],dict)): raise ValueError('Bad telemetry')
            processed.append(path)
            c.execute('SELECT 1 FROM rehab_sample WHERE session_id=? AND seq=?',(sid,x['seq']))
            if c.fetchone(): continue
            sample=x['event']=='sample'
            valid=bool(x['signal_valid'] and not x['practice'] and sample)
            c.execute('''INSERT INTO rehab_sample(session_id,seq,captured_at,received_at,elapsed_ms,event_type,practice,signal_valid,metrics)
              VALUES (?,?,?,utc_now(),?,?,?,?,?)''',
              (sid,x['seq'],x['captured_utc'],x['elapsed_ms'],x['event'],bool(x['practice']),valid,
               json.dumps(x['metrics'],ensure_ascii=False,allow_nan=False)))
            c.execute('''UPDATE rehab_session SET last_seq=max(last_seq,?),sample_count=sample_count+?,
              valid_count=valid_count+?,practice_count=practice_count+?,
              state=iif(state='starting','running',state) WHERE id=?''',
              (x['seq'],sample,valid,sample and bool(x['practice']),sid))
        done=outcome.exists() and len(pending)<128 and not any(p not in processed for p in folder.glob('*.json'))
        if done:
            status,ended=outcome.read_text('ascii').split('|')
            if status not in ('closed','interrupted','launch_failed'): raise ValueError('Bad session state')
            c.execute('''UPDATE rehab_session SET state=iif(?='closed' AND sample_count=0,'interrupted',?),
                         ended_at=? WHERE id=?''',(status,status,ended,sid))
    # Files remain recoverable until commit. Replayed sequence numbers cannot increment counters twice.
    for path in processed: path.unlink(missing_ok=True)
    if done:
        outcome.unlink(missing_ok=True)
        try: folder.rmdir()
        except OSError: pass

def finish(folder,state):
    part=folder/'closed.part'
    part.write_text(state+'|'+dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d %H:%M:%S.%f'),encoding='ascii')
    part.replace(folder/'closed')

def drain():
    global last_error
    errors=[]
    for folder in QUEUE.iterdir():
        if folder.is_dir() and re.fullmatch('[a-f0-9]{32}',folder.name):
            try: sync_folder(folder)
            except Exception as e:
                errors.append(type(e).__name__)
                if isinstance(e,sqlite3.OperationalError): break
    last_error=','.join(errors)

def history(uid):
    with transaction() as c:
        c.execute('''SELECT s.id,s.game,s.started_at,s.ended_at,s.state,s.sample_count,s.valid_count,s.practice_count,
                 s.pain_after,s.fatigue_after,s.assistance,a.affected_side,a.arm_stage,a.hand_stage,
                 a.fma_ue,a.assessed_on,p.elapsed_ms,p.captured_at,p.practice,p.signal_valid,p.metrics
                 FROM rehab_session s JOIN rehab_assessment a ON a.id=s.assessment_id
                 LEFT JOIN rehab_sample p ON p.session_id=s.id AND p.seq=s.last_seq
                 WHERE s.account_id=? ORDER BY s.started_at DESC LIMIT 60''',(uid,))
        rows=c.fetchall()
        for row in rows:
            row['metrics']=json.loads(row['metrics'] or '{}')
        c.execute('''SELECT COUNT(*) AS sessions,COALESCE(SUM(sample_count),0) AS samples,
          COALESCE(SUM(valid_count),0) AS valid,COUNT(DISTINCT game) AS games FROM rehab_session
          WHERE account_id=? AND sample_count>0''',(uid,))
        stats=c.fetchone()
    return dict(rows=rows,stats=stats,queueError=bool(last_error))

def after(uid,d):
    pain=number(d,'pain',0,10)
    fatigue=number(d,'fatigue',0,10)
    if pain is None and fatigue is None: raise Feedback('请至少填写一项。')
    with transaction() as c:
        c.execute('''UPDATE rehab_session SET pain_after=COALESCE(?,pain_after),fatigue_after=COALESCE(?,fatigue_after)
                     WHERE id=? AND account_id=? AND state IN ('closed','interrupted')''',(pain,fatigue,d.get('id'),uid))
        if not c.rowcount: raise Feedback('记录未变更，请核对场次。')
    return {}

last_error=''
class Desktop:
    def __init__(self):
        self.user=None
        self.active=None

    def launch(self,d):
        if self.active and self.active.is_alive(): raise Feedback('请先退出当前训练游戏。')
        game=d.get('game')
        if game not in GAMES: raise Feedback('请选择已有游戏。')
        exe=ROOT.parent/'resources/app/games'/game/GAMES[game]
        if not exe.is_file(): raise Feedback('游戏文件不完整。')
        sid=new_session(self.user['account'],d)
        folder=QUEUE/sid
        folder.mkdir(parents=True)
        try:
            child=subprocess.Popen([str(exe)],cwd=exe.parent,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,env=dict(os.environ,KY_EVENT_DIR=str(folder),KY_GAME=game))
        except OSError:
            finish(folder,'launch_failed')
            raise Feedback('启动游戏失败，请检查文件。')
        def watcher():
            code=child.wait()
            finish(folder,'closed' if code==0 else 'interrupted')
        self.active=threading.Thread(target=watcher)
        self.active.start()
        return dict(id=sid)

    def handle(self,op,d):
        if op=='busy':
            return {'active':bool(self.active and self.active.is_alive())}
        if op=='logout':
            self.user=None
            return {}
        if op=='exists':
            name=username(d)
            with transaction() as c:
                c.execute('SELECT 1 FROM rehab_account WHERE name_key=?',(name.casefold(),))
                return {'exists':bool(c.fetchone())}
        if op in ('login','register'):
            self.user=None
            result=authenticate(op,d)
            if op=='login': self.user=result
            return result
        if not self.user: raise Feedback('请重新登录。')
        if op=='care':return clinic.handle(transaction,self.user,d,Feedback,number)
        if op=='launch':
            clinic.gate(transaction,self.user,Feedback)
            return self.launch(d)
        if op=='history': return history(self.user['account'])
        if op=='review':
            with transaction() as c:
                c.execute("SELECT * FROM rehab_session_review WHERE session_id=? AND account_id=?",(d.get('id'),self.user['account']))
                row=c.fetchone()
                if not row: raise Feedback('未找到当前账号的这场训练。')
                return row
        if op=='after': return after(self.user['account'],d)
        raise Feedback('操作无效。')

def serve():
    QUEUE.mkdir(parents=True,exist_ok=True)
    app=Desktop()
    stop=threading.Event()
    def pump():
        while not stop.is_set():
            drain()
            stop.wait(.35)
    worker=threading.Thread(target=pump,daemon=True)
    worker.start()
    try:
        for line in sys.stdin:
            req={}
            try:
                req=json.loads(line)
                data=app.handle(req['op'],req.get('data',{}))
                reply={'ok':True,'data':data}
            except Feedback as e: reply={'ok':False,'message':str(e)}
            except Exception as e:
                print(type(e).__name__,file=sys.stderr)
                reply={'ok':False,'message':'本地记录暂时不可用，请检查磁盘空间和目录权限。'}
            print(json.dumps(dict(reply,id=req.get('id')),default=str,ensure_ascii=False),flush=True)
    finally:
        if app.active: app.active.join()
        stop.set()
        worker.join()
        drain()

def recover():
    # An earlier interrupted worker can leave samples and a running status.
    QUEUE.mkdir(exist_ok=True)
    with transaction() as c:
        c.execute("SELECT id FROM rehab_session WHERE state IN ('starting','running')")
        runs=c.fetchall()
    for row in runs:
        if not re.fullmatch('[a-f0-9]{32}',row['id']):continue
        folder=QUEUE/row['id']
        folder.mkdir(exist_ok=True)
        if not (folder/'closed').exists():finish(folder,'interrupted')
    drain()
if __name__=='__main__':
    with (DATA/'worker.lock').open('a+b') as lock:
        lock.seek(0)
        try: msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        except OSError: sys.exit(2)
        install()
        recover()
        serve()
