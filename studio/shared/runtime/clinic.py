"""All queries use the worker's authenticated identity. Visit dates are local dates."""
import json,datetime as dt,unicodedata
from pathlib import Path

def quiz(answers,error):
    if not isinstance(answers,list) or len(answers)!=10 or not all(type(n)==int and 0<=n<=4 for n in answers):
        raise error('请完成全部 10 题。')
    score=sum(answers)
    rank=0 if score<=10 else 1 if score<=25 else 2 if score<=35 else 3
    # Game preference only. No clinical staging or prescription.
    choices=['brain']
    if answers[0]>=2 and answers[7]>=3:choices.append('arm')
    if answers[3]>=2:choices.append('forearm')
    if min(answers[4:6])>=2:choices.append('hand')
    if min(answers[i] for i in (0,3,4,5,7))>=3:choices.append('fusion')
    order=[['brain'],['arm','forearm','hand'],['forearm','hand','arm'],['hand','fusion','forearm','arm']][rank]
    if score>=39:order=['fusion']+order
    game=next((k for k in order if k in choices),'brain') if answers[7]>=2 else None
    return score,['初级','中级','高级','精细'][rank],game

def gate(transaction,user,error):
    if user['role']=='doctor':raise error('请患者本人登录后启动训练。')
    with transaction() as c:
        r=c.execute('SELECT game FROM care_quiz WHERE account=? ORDER BY id DESC LIMIT 1',(user['account'],)).fetchone()
        if not r:raise error('请先完成训练前 10 题自评。')
        if not r['game']:raise error('请暂停训练，先请康复专业人员评估肩部情况。')

def handle(transaction,user,d,error,number):
    uid=user['account']
    doc=user['role']=='doctor'
    action=d.get('action')
    if action=='demo':
        if not doc:raise error('仅医生可查看演示档案。')
        try:return json.loads(Path(__file__).with_name('demo.json').read_text('utf8'))
        except (OSError,ValueError):raise error('无法读取演示档案，请检查安装文件。')
    def field(key,length=64):
        val=d.get(key) or ''
        if not isinstance(val,str) or len(val)>length:raise error('输入过长或格式有误。')
        return val.strip()
    def day(name):
        try:
            value=dt.date.fromisoformat(field(name,10))
            if value>dt.date.today():raise ValueError
            return value.isoformat()
        except ValueError:raise error('日期无效或晚于今天。')
    def snapshot(c,aid,full=False):
        p=c.execute("""SELECT a.id,a.username,p.name,p.sex,p.age,p.onset,p.diagnosis,dr.username AS doctor
            FROM rehab_account a LEFT JOIN care_profile p ON p.account=a.id
            LEFT JOIN rehab_account dr ON p.doctor=dr.id WHERE a.id=?""",(aid,)).fetchone()
        p['quiz']=c.execute('SELECT score,level,created,game FROM care_quiz WHERE account=? ORDER BY id DESC LIMIT 1',(aid,)).fetchone()
        p.update(c.execute("""SELECT count(*) AS sessions,sum(valid_count>0) AS validSessions,max(started_at) AS last
            FROM rehab_session WHERE account_id=? AND sample_count>0""",(aid,)).fetchone())
        p['visit']=c.execute("""SELECT v.day,f.due FROM care_visit v LEFT JOIN care_followup f ON f.visit=v.id
            WHERE v.account=? ORDER BY v.day DESC,v.id DESC LIMIT 1""",(aid,)).fetchone()
        p['latest']=c.execute('SELECT game FROM rehab_session WHERE account_id=? AND sample_count>0 ORDER BY started_at DESC LIMIT 1',(aid,)).fetchone()
        # Most recent non-empty measurement per field. Preserve the source for each value.
        for field_name,source in [('arm','arm_stage'),('hand','hand_stage'),('fma','fma_ue')]:
            p[field_name]=c.execute(f"""SELECT {field_name} AS value,day,'医生' AS src FROM care_visit
                WHERE account=? AND {field_name} IS NOT NULL ORDER BY day DESC,id DESC LIMIT 1""",(aid,)).fetchone()
            if not p[field_name]:
                p[field_name]=c.execute(f"""SELECT {source} AS value,assessed_on AS day,'转录' AS src
                  FROM rehab_assessment WHERE account_id=? AND {source} IS NOT NULL ORDER BY assessed_on DESC,id DESC LIMIT 1""",(aid,)).fetchone()
        if full:
            p['performance']=c.execute("""WITH latest AS (
              SELECT id,started_at,game FROM rehab_session WHERE account_id=? AND valid_count>0
              ORDER BY started_at DESC LIMIT 60)
              SELECT s.game,s.started_at,
                ROUND(MAX(CASE WHEN m.metrics->>'$.arm_side'='left' THEN m.metrics->>'$.arm_Angle' END),1) AS leftArm,
                ROUND(MAX(CASE WHEN m.metrics->>'$.arm_side'='right' THEN m.metrics->>'$.arm_Angle' END),1) AS rightArm,
                MAX(m.metrics->>'$.forearm_leftPronationCorrectCount') AS leftPronation,
                MAX(m.metrics->>'$.forearm_rightPronationCorrectCount') AS rightPronation,
                MAX(m.metrics->>'$.forearm_leftSupinationCorrectCount') AS leftSupination,
                MAX(m.metrics->>'$.forearm_rightSupinationCorrectCount') AS rightSupination,
                MAX(CASE WHEN m.metrics->>'$.hand_side'='left' THEN m.metrics->>'$.hand_currentScore' END) AS leftHand,
                MAX(CASE WHEN m.metrics->>'$.hand_side'='right' THEN m.metrics->>'$.hand_currentScore' END) AS rightHand,
                ROUND(AVG(m.metrics->>'$.bci_Attention'),1) AS attention,
                COUNT(DISTINCT m.metrics->>'$.fusion_Step') AS steps
              FROM latest s JOIN rehab_sample m ON m.session_id=s.id
              WHERE m.signal_valid=1 AND m.practice=0 AND m.event_type='sample'
              GROUP BY s.id ORDER BY s.started_at""",(aid,)).fetchall()
            p['visits']=c.execute("""SELECT v.day,v.arm,v.hand,v.fma,v.notes,a.username AS author,f.due FROM care_visit v
             LEFT JOIN care_followup f ON f.visit=v.id
             JOIN rehab_account a ON v.doctor=a.id WHERE account=? ORDER BY v.day DESC,v.id DESC""",(aid,)).fetchall()
            p['quizzes']=c.execute('SELECT level,score,game,created FROM care_quiz WHERE account=? ORDER BY id DESC LIMIT 30',(aid,)).fetchall()
            p['history']=c.execute("""SELECT s.game,s.started_at,s.state,s.sample_count,s.valid_count,s.practice_count,
            s.pain_before,s.pain_after,s.fatigue_before,s.fatigue_after,a.arm_stage,a.hand_stage,a.fma_ue,a.assessed_on,
            a.affected_side,s.assistance FROM rehab_session s JOIN rehab_assessment a ON a.id=s.assessment_id
            WHERE s.account_id=? AND s.sample_count>0 ORDER BY s.started_at DESC""",(aid,)).fetchall()
        return p
    with transaction() as c:
        if doc:
            if action=='list':
                ids=c.execute('SELECT account FROM care_profile WHERE doctor=? ORDER BY updated DESC',(uid,)).fetchall()
                return [snapshot(c,row['account']) for row in ids]
            target=field('id')
            if action not in ('detail','visit') or not c.execute('SELECT 1 FROM care_profile WHERE account=? AND doctor=?',(target,uid)).fetchone():
                raise error('患者未授权或已取消关联。')
            if action=='visit':
                visit_day=day('day')
                c.execute('INSERT INTO care_visit(account,doctor,day,arm,hand,fma,notes,created) VALUES(?,?,?,?,?,?,?,utc_now())',
                    (target,uid,visit_day,number(d,'arm',1,6),number(d,'hand',1,6),number(d,'fma',0,66),field('notes',500)))
                if field('due'):
                    try:due=dt.date.fromisoformat(field('due',10)).isoformat()
                    except ValueError:raise error('请核对复诊日期。')
                    if due<=visit_day:raise error('下次复诊应晚于本次就诊。')
                    c.execute('INSERT INTO care_followup(visit,due) VALUES(?,?)',(c.lastrowid,due))
            return snapshot(c,target,True)
        if d.get('id') and d['id']!=uid:raise error('只能访问自己的记录。')
        if action=='profile':
            name=field('name',40)
            sex=field('sex',2)
            if sex not in ('男','女',''):raise error('性别选项无效。')
            doctor=None
            key=unicodedata.normalize('NFKC',field('doctor')).casefold()
            if key:
                if user['role']!='patient':raise error('请使用患者本人账号关联医生。')
                doctor=c.execute("SELECT id FROM rehab_account WHERE name_key=? AND role='doctor'",(key,)).fetchone()
                if not doctor:raise error('找不到该医生。请核对医生在本版本注册的账号。')
            c.execute("""INSERT INTO care_profile(account,name,sex,age,diagnosis,onset,doctor,updated)
              VALUES(?,?,?,?,?,?,?,utc_now()) ON CONFLICT(account) DO UPDATE SET
              name=excluded.name,sex=excluded.sex,age=excluded.age,diagnosis=excluded.diagnosis,
              onset=excluded.onset,doctor=excluded.doctor,updated=excluded.updated""",
              (uid,name,sex,number(d,'age',0,120),field('diagnosis',120),day('onset') if field('onset') else '',doctor and doctor['id']))
        elif action=='quiz':
            result=quiz(d.get('answers'),error)
            c.execute('INSERT INTO care_quiz(account,created,answers,score,level,game) VALUES(?,utc_now(),?,?,?,?)',
            (uid,json.dumps(d['answers']),*result))
        elif action!='detail':raise error('操作不可用。')
        return snapshot(c,uid,True)
