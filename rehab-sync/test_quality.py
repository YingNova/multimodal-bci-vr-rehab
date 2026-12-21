"""Synthetic inputs in a disposable database for outage recovery and reporting tests."""
from test_mysql import sandbox_db
from unittest.mock import patch
import json,secrets
import service as s

def run():
    u=s.authenticate('register',dict(username='qa_report',password=secrets.token_hex(12),email='qa@example.invalid',role='patient'))
    def session(game,samples):
        sid=s.new_session(u['account'],dict(game=game))
        folder=s.QUEUE/sid
        folder.mkdir()
        for i,(ms,practice,valid,data) in enumerate(samples,1):
            msg=dict(seq=i,elapsed_ms=ms,captured_utc='2025-01-01 07:59:12.000',game=game,practice=practice,signal_valid=valid,event='sample',metrics=data)
            (folder/f'{i:010}.json').write_text(json.dumps(msg),encoding='utf8')
        s.finish(folder,'closed')
        with patch.object(s,'connect',side_effect=s.pymysql.OperationalError(2003,'qa_offline')):
            s.drain()
            assert s.last_error and len(list(folder.glob('*.json')))==len(samples)
        s.drain()
        assert not s.last_error,s.last_error
        assert not folder.exists()
        with s.transaction() as c:
            c.execute('SELECT * FROM rehab_session_review WHERE session_id=%s',(sid,))
            return c.fetchone()
    def arm(a):
        return dict(arm_Angle=a,arm_Score=3,arm_side='left',arm_Lean=5)
    row=session('arm',[(0,True,True,arm(175)),(500,False,True,arm(32)),(1050,False,True,arm(35)),(1600,False,False,arm(179)),(2100,False,True,arm(31)),(7100,False,True,arm(55))])
    assert row['left_arm_peak_deg']==55 and row['right_arm_peak_deg'] is None and row['arm_success_peak']==3
    assert row['valid_count']==4 and row['sample_count']==6 and row['practice_count']==1 and row['signal_pct']==80
    assert float(row['observed_seconds'])==.55
    row=session('forearm',[(500,False,True,dict(forearm_rightSupinationCorrectCount=3))])
    assert row['right_supination_peak']==3 and row['left_pronation_peak'] is None
    row=session('hand',[(500,False,True,dict(hand_currentScore=8,hand_side='left'))])
    assert row['left_hand_score_peak']==8 and row['right_hand_score_peak'] is None
    row=session('brain',[(500,False,True,dict(bci_Attention=22,bci_BankDegrees=-18)),(1000,False,True,dict(bci_Attention=42,bci_BankDegrees=8))])
    assert row['attention_avg']==32 and row['head_tilt_abs_peak_deg']==18
    row=session('fusion',[(500,True,True,dict(fusion_Step='Sea')),(1000,False,True,dict(fusion_Step='RightArm'))])
    assert row['fusion_steps']=='RightArm'
    print('OK 5 synthetic summaries, practice exclusion, invalid and missing values, paired duration, offline replay')
if __name__=='__main__':
    with sandbox_db(): run()
