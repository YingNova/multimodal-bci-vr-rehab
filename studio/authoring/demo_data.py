"""Extract just the eight bundled examples, never query a local account database."""
from datetime import date, timedelta
import re

# Original ID suffix -> expected display name, game, minutes, successful trials for each session.
EXAMPLES = {
    1: ('王建国','arm',16,[5,6,7,6,8,9]),
    2: ('刘屹','brain',11,[4,6,5,6,7,7]),
    3: ('李媛','forearm',15,[11,13,12,15,15,16]),
    4: ('王凯谦','brain',9,[3,5,4,6,5,6]),
    5: ('刘妍','hand',14,[6,7,9,8,9,10]),
    6: ('谢俊昌','arm',13,[4,6,5,7,8,8]),
    7: ('陈建国','fusion',19,[2,3,3,4,3,4]),
    8: ('周淑华','forearm',17,[12,12,15,14,16,17]),
}
METRICS = {
    'arm': ('目标角度保持成功',12,'次'),
    'brain': ('成功穿环',10,'次'),
    'forearm': ('旋前旋后方向正确',20,'次'),
    'hand': ('对指与握放成功',12,'次'),
    'fusion': ('完成训练环节',4,'项')
}

def extract(source):
    def fields(row):
        return {key: value or int(num) for key,value,num in re.findall(r"(\w+):(?:'([^']+)'|(\d+))",row)}
    profiles=[fields(row) for row in source.splitlines()[760:782] if "{id:'20260500" in row]
    timeline=[fields(row) for row in source.splitlines()[783:791] if "patient:'" in row]
    assert len(profiles)==len(timeline)==8
    result=[]
    for suffix,(name,game,minutes,scores) in EXAMPLES.items():
        p,=[entry for entry in profiles if entry['id']==f'20260500{suffix}' and entry['name']==name]
        t,=[entry for entry in timeline if entry['patient']==name]
        stamp,clock=t['time'].split()
        # Keep the original order and exact clock times as a fixed historical snapshot.
        last=date.fromisoformat('2026-'+{'今天':'10-27','昨天':'10-26'}.get(stamp,stamp))
        item={k:p[k] for k in ('id','name','gender','age','diagnosis','brunnstrom','level')}
        if 'firstVisit' in p:item['firstVisit']=date(*map(int,p['firstVisit'].split('.'))).isoformat()
        assert item['level']==t['level']
        metric,total,unit=METRICS[game]
        item.update(game=game,metric=metric,total=total,unit=unit,sessions=[])
        for i,(days,offset) in enumerate(zip([14,11,8,5,2,0],[-2,-1,1,-2,0,0])):
            assert 0<=scores[i]<=total
            hour=clock if not days else f'{9+(suffix+i*3)%8:02}:{(suffix*12+i*7)%60:02}'
            item['sessions'].append(dict(time=f'{last-timedelta(days=days)} {hour}',minutes=minutes+offset,success=scores[i]))
        result.append(item)
    return sorted(result,key=lambda p:p['sessions'][-1]['time'],reverse=True)
