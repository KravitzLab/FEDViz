"""Independent scientific oracle. Generate event CSVs from latent choices/outcomes,
then calculate expected metrics from the latent design, not from FEDViz rows.
Standard-library only. Run: python3 tests/scientific-reference.py
"""
import json
import math
import random
from datetime import datetime, timedelta
from statistics import mean
from pathlib import Path

def ratio(a,b):
    return a/b if b else None

def make_case(seed, n, accuracy, delay, schedule, gap=False):
    rng=random.Random(seed)
    start=datetime(2025,1,1,18)
    rows=[]
    l=r=p=0
    def emit(t,event,rich):
        rows.append([str(start+timedelta(seconds=t)),event,"Bandit100" if schedule==100 else "Bandit80",rich,schedule if rich=="Left" else 100-schedule,100-schedule if rich=="Left" else schedule,l,r,p])
    emit(0,"Startup","Left")
    choices=[]
    for i in range(n):
        rich="Left" if (i//30)%2==0 else "Right"
        side=rich if rng.random()<accuracy else ("Right" if rich=="Left" else "Left")
        reward=rng.random()<(schedule if side==rich else 100-schedule)/100
        t=1+i*delay+(9*3600 if gap and i>=n//2 else 0)
        segment=int(gap and i>=n//2)
        if gap and i==n//2: emit(t-1,"Startup",rich)
        l+=side=="Left";r+=side=="Right"
        emit(t,side,rich)
        if reward:
            p+=1;emit(t+1,"Pellet",rich)
        choices.append((t,side,rich,reward,segment))
    end=choices[-1][0]+10
    emit(end,"Status",choices[-1][2])
    def expected(a,b,first,last):
        q=choices[a:b]
        wins=[];losses=[]
        for x,y in zip(q,q[1:]):
            if x[4]!=y[4]: continue
            dt=y[0]-x[0]
            if x[3] and dt<=600: wins.append(x[1]==y[1])
            if not x[3] and dt<=120: losses.append(x[1]!=y[1])
        pre=[];switches=0;criterion=[];first_new=[]
        for j in range(1,len(q)):
            if q[j][2]==q[j-1][2] or q[j][4]!=q[j-1][4]: continue
            switches+=1
            before=q[max(0,j-11):j]
            if len(before)==11 and all(x[2]==q[j-1][2] and x[4]==q[j][4] for x in before):
                pre.append(mean(x[1]==x[2] for x in before[:10]))
            after=[]
            for x in q[j:]:
                if x[2]!=q[j][2] or x[4]!=q[j][4]: break
                after.append(x[1]==x[2])
            if any(after): first_new.append(after.index(True))
            for k in range(5,len(after)+1):
                if sum(after[k-5:k])>=4:
                    criterion.append(k);break
        pellets=sum(x[3] for x in q)
        return {"Total_pokes":len(q),"Total_pellets":pellets,"Left_Poke":sum(x[1]=="Left" for x in q),"Right_Poke":sum(x[1]=="Right" for x in q),"Accuracy":ratio(sum(x[1]==x[2] for x in q),len(q)),"Win-stay":ratio(sum(wins),len(wins)),"Lose-shift":ratio(sum(losses),len(losses)),"PeakAccuracy":mean(pre) if pre else None,"Bandit_reversals":switches,"Reversal_criterion_attainment_pct":ratio(100*len(criterion),switches),"Reversal_new_side_attainment_pct":ratio(100*len(first_new),switches),"Trials_to_criterion":mean(criterion) if criterion else None,"Perseveration_choices":mean(first_new) if first_new else None,"Recording_hours":(last-first)/3600,"Daily_Pellets":ratio(pellets*86400,last-first)}
    head="DateTime,Event,Session_Type,High_Prob_Poke,Prob_left,Prob_right,Left_Poke_Count,Right_Poke_Count,Pellet_Count"
    csv="\n".join([head]+[",".join(map(str,row)) for row in rows])
    k=min(55,n-1)
    return {"name":f"oracle-{seed}.csv","csv":csv,"cases":[{"mode":"All data","expected":expected(0,n,0,end)},{"mode":"Trials","edge":"First","limit":k,"expected":expected(0,k,0,choices[k][0])},{"mode":"Trials","edge":"Last","limit":k,"expected":expected(n-k,n,choices[n-k][0],end)}]}

def main():
    cases=[make_case(2026+i,90+i%4*30,[0,.25,.5,.75,1][i%5],[10,130,620][i%3],[100,80][i%2],i%4==0) for i in range(20)]
    output=Path("test-results/scientific-reference.json")
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(cases,allow_nan=False))
    print(f"Generated {len(cases)} independent recordings, {sum(len(c['cases']) for c in cases)} analysis windows")

if __name__=="__main__":
    main()
