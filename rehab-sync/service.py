"""Private Electron child. All client commands are JSON lines over the inherited stdin pipe."""
from __future__ import annotations
import datetime as dt
import json, os, re, sys, secrets, subprocess, threading, time, unicodedata, uuid
from contextlib import contextmanager
from pathlib import Path
import pymysql
from werkzeug.security import generate_password_hash, check_password_hash

ROOT = Path(__file__).resolve().parent
SQL_DIR = ROOT.parent/'sql'/'rehab-sync'
CONFIG = Path(os.environ.get('KY_DB_CONFIG') or Path.home()/'.kangyou'/'local_config.json').expanduser()
GAMES = {'arm':'SkyClock Arm Rehab.exe','forearm':'BilibiliChangjingStudy.exe','hand':'HandsRehab2.exe',
         'brain':'BrainRehab2.exe','fusion':'SpringRehab.exe'}
DB_NAME='stroke_rehab_game'
QUEUE=ROOT/'pending'
class Feedback(Exception): pass

def connect():
    cfg=json.loads(CONFIG.read_text('utf-8-sig'))
    return pymysql.connect(host='127.0.0.1',port=3306,user=cfg['MYSQL_USER'],
        password=cfg['MYSQL_PASSWORD'],database=DB_NAME,charset='utf8mb4',
        cursorclass=pymysql.cursors.DictCursor,connect_timeout=3,read_timeout=6,write_timeout=6,
        init_command="SET time_zone = '+00:00'")

@contextmanager
def transaction():
    db=connect()
    try:
        with db.cursor() as cur: yield cur
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

def install():
    with transaction() as c:
        for stmt in (SQL_DIR/'schema.sql').read_text('utf8').split(';'):
            if stmt.strip(): c.execute(stmt)
        c.execute((SQL_DIR/'review.sql').read_text('utf8'))
        c.execute('SELECT COUNT(*) AS n FROM rehab_latest')
        return c.fetchone()['n']

def number(d,key,low,high):
    v=d.get(key)
    if v is None or v=='': return None
    if type(v)!=int or not low<=v<=high: raise Feedback('评估数据超出范围，请核对。')
    return v

def username(d):
    name=unicodedata.normalize('NFKC',str(d.get('username',''))).strip()
    if not re.fullmatch(r'[\w.@+\-]{2,64}',name): raise Feedback('用户名请使用 2–64 位文字、数字或 . @ + - _。')
    return name

def old_accounts(c,name):
    # Only the selected login is read. A collision across old roles must be resolved explicitly.
    result=[]
    for table,pk,role in [('patient_info','patient_id','patient'),('doctor_info','doctor_id','doctor'),('escort_info','escort_id','caregiver')]:
        c.execute('SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=%s',(table,))
        if not c.fetchone(): continue
        c.execute(f'SELECT {pk} AS old_id, pwd, role FROM {table} WHERE username=%s LIMIT 2',(name,))
        for old in c.fetchall():
            result.append((table,old['old_id'],'admin' if role=='doctor' and old['role']=='admin' else role,old['pwd']))
    return result

def record(c,uid,what):
    c.execute('INSERT INTO rehab_auth_event(account_id,event_type,occurred_at) VALUES(%s,%s,UTC_TIMESTAMP(3))',(uid,what))

def authenticate(action,d):
    name=username(d)
    password=d.get('password')
    if not isinstance(password,str) or not 1<=len(password)<=256: raise Feedback('请输入有效密码。')
    role=d.get('role')
    email=str(d.get('email') or '').strip()
    with transaction() as c:
        c.execute('SELECT * FROM rehab_account WHERE username=%s',(name,))
        account=c.fetchone()
        if action=='register' and account: raise Feedback('该账号已注册，请直接登录。')
        if account:
            if not check_password_hash(account['password_hash'],password): raise Feedback('账号或密码不正确。')
            uid=account['id']
            role=account['role']
            name=account['username']
        else:
            matches=old_accounts(c,name)
            legacy=None
            old_id=None
            if matches:
                if action=='register': raise Feedback('该账号已注册，请直接登录。')
                if len(matches)>1: raise Feedback('旧库中有同名账号，请联系管理员核对身份。')
                legacy,old_id,role,previous=matches[0]
                if not previous or not secrets.compare_digest(str(previous).encode(),password.encode()):
                    raise Feedback('账号或密码不正确。')
                email=''
            else:
                if action=='login': raise Feedback('账号或密码不正确。')
                if role not in ('doctor','caregiver','patient'): raise Feedback('请选择可注册的角色。')
                if len(password)<6: raise Feedback('密码至少 6 位。')
                if len(email)>254 or not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email):
                    raise Feedback('请填写有效邮箱。')
            uid=uuid.uuid4().hex
            try:
                c.execute('''INSERT INTO rehab_account(id,username,password_hash,email,role,legacy_kind,legacy_id,created_at)
                  VALUES (%s,%s,%s,%s,%s,%s,%s,UTC_TIMESTAMP(3))''',
                  (uid,name,generate_password_hash(password,method='scrypt'),email or None,role,legacy,old_id))
            except pymysql.IntegrityError:
                raise Feedback('该账号已注册，请直接登录。')
            record(c,uid,'migrate' if legacy else 'register')
        if action=='login':
            c.execute('UPDATE rehab_account SET last_login_at=UTC_TIMESTAMP(3) WHERE id=%s',(uid,))
            record(c,uid,'login')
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
        c.execute('''SELECT id FROM rehab_assessment WHERE account_id=%s AND affected_side=%s
          AND arm_stage <=> %s AND hand_stage <=> %s AND fma_ue <=> %s AND assessed_on <=> %s ORDER BY id DESC LIMIT 1''',
          (uid,side,arm,hand,fma,date))
        found=c.fetchone()
        if found: aid=found['id']
        else:
            c.execute('''INSERT INTO rehab_assessment(account_id,affected_side,arm_stage,hand_stage,fma_ue,assessed_on,recorded_at)
              VALUES (%s,%s,%s,%s,%s,%s,UTC_TIMESTAMP(3))''',(uid,side,arm,hand,fma,date))
            aid=c.lastrowid
        c.execute('''INSERT INTO rehab_session(id,account_id,assessment_id,game,assistance,pain_before,fatigue_before,started_at,state)
          VALUES (%s,%s,%s,%s,%s,%s,%s,UTC_TIMESTAMP(3),'starting')''',
          (sid,uid,aid,game,assistance,number(d,'pain',0,10),number(d,'fatigue',0,10)))
    return sid

def sync_folder(folder):
    pending=sorted(folder.glob('[0-9]'*10+'.json'))[:128]
    outcome=folder/'closed'
    if not pending and not outcome.exists(): return
    sid=folder.name
    processed=[]
    with transaction() as c:
        c.execute('SELECT game,last_seq,state FROM rehab_session WHERE id=%s FOR UPDATE',(sid,))
        run=c.fetchone()
        if not run: raise ValueError("No matching session")
        for path in pending:
            if path.stat().st_size>65536: raise ValueError('Oversized telemetry')
            x=json.loads(path.read_text('utf8'))
            if (x['game']!=run['game'] or x['seq']!=int(path.stem) or x['event'] not in ('ready','sample','exit')
                or not isinstance(x['metrics'],dict)): raise ValueError('Bad telemetry')
            processed.append(path)
            c.execute('SELECT 1 FROM rehab_sample WHERE session_id=%s AND seq=%s',(sid,x['seq']))
            if c.fetchone(): continue
            sample=x['event']=='sample'
            valid=bool(x['signal_valid'] and not x['practice'] and sample)
            c.execute('''INSERT INTO rehab_sample(session_id,seq,captured_at,received_at,elapsed_ms,event_type,practice,signal_valid,metrics)
              VALUES (%s,%s,%s,UTC_TIMESTAMP(3),%s,%s,%s,%s,%s)''',
              (sid,x['seq'],x['captured_utc'],x['elapsed_ms'],x['event'],bool(x['practice']),valid,
               json.dumps(x['metrics'],ensure_ascii=False,allow_nan=False)))
            c.execute('''UPDATE rehab_session SET last_seq=GREATEST(last_seq,%s),sample_count=sample_count+%s,
              valid_count=valid_count+%s,practice_count=practice_count+%s,
              state=IF(state='starting','running',state) WHERE id=%s''',
              (x['seq'],sample,valid,sample and bool(x['practice']),sid))
        done=outcome.exists() and len(pending)<128 and not any(p not in processed for p in folder.glob('*.json'))
        if done:
            status,ended=outcome.read_text('ascii').split('|')
            if status not in ('closed','interrupted','launch_failed'): raise ValueError('Bad session state')
            c.execute('''UPDATE rehab_session SET state=IF(%s='closed' AND sample_count=0,'interrupted',%s),
                         ended_at=%s WHERE id=%s''',(status,status,ended,sid))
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
                if isinstance(e,pymysql.OperationalError): break
    last_error=','.join(errors)

def history(uid):
    with transaction() as c:
        c.execute('''SELECT s.id,s.game,s.started_at,s.ended_at,s.state,s.sample_count,s.valid_count,s.practice_count,
                 s.pain_after,s.fatigue_after,s.assistance,a.affected_side,a.arm_stage,a.hand_stage,
                 a.fma_ue,a.assessed_on,p.elapsed_ms,p.captured_at,p.practice,p.signal_valid,p.metrics
                 FROM rehab_session s JOIN rehab_assessment a ON a.id=s.assessment_id
                 LEFT JOIN rehab_sample p ON p.session_id=s.id AND p.seq=s.last_seq
                 WHERE s.account_id=%s ORDER BY s.started_at DESC LIMIT 60''',(uid,))
        rows=c.fetchall()
        for row in rows:
            row['metrics']=json.loads(row['metrics'] or '{}')
        c.execute('''SELECT COUNT(*) AS sessions,COALESCE(SUM(sample_count),0) AS samples,
          COALESCE(SUM(valid_count),0) AS valid,COUNT(DISTINCT game) AS games FROM rehab_session
          WHERE account_id=%s AND sample_count>0''',(uid,))
        stats=c.fetchone()
    return dict(rows=rows,stats=stats,queueError=bool(last_error))

def after(uid,d):
    pain=number(d,'pain',0,10)
    fatigue=number(d,'fatigue',0,10)
    if pain is None and fatigue is None: raise Feedback('请至少填写一项。')
    with transaction() as c:
        c.execute('''UPDATE rehab_session SET pain_after=COALESCE(%s,pain_after),fatigue_after=COALESCE(%s,fatigue_after)
                     WHERE id=%s AND account_id=%s AND state IN ('closed','interrupted')''',(pain,fatigue,d.get('id'),uid))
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
        exe=ROOT/'Release/resources/app/games'/game/GAMES[game]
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
        if op=='logout':
            self.user=None
            return {}
        if op=='exists':
            name=username(d)
            with transaction() as c:
                c.execute('SELECT 1 FROM rehab_account WHERE username=%s',(name,))
                return {'exists':bool(c.fetchone() or old_accounts(c,name))}
        if op in ('login','register'):
            self.user=None
            result=authenticate(op,d)
            if op=='login': self.user=result
            return result
        if not self.user: raise Feedback('请重新登录。')
        if op=='launch': return self.launch(d)
        if op=='history': return history(self.user['account'])
        if op=='review':
            with transaction() as c:
                c.execute("SELECT * FROM rehab_session_review WHERE session_id=%s AND account_id=%s",(d.get('id'),self.user['account']))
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
                reply={'ok':False,'message':'数据库暂时不可用，请检查本机 MySQL 服务与配置。'}
            print(json.dumps(dict(reply,id=req.get('id')),default=str,ensure_ascii=False),flush=True)
    finally:
        if app.active: app.active.join()
        stop.set()
        worker.join()
        drain()

if __name__=='__main__':
    if '--install' in sys.argv: print('Schema ready. Sessions:',install())
    else: serve()
