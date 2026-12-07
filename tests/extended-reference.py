"""Independent numerical fixtures for FEDViz. Python 3, NumPy and SciPy.
No FEDViz implementation is imported. All random fixtures are seeded.
"""
import json, math
from pathlib import Path
import numpy as np
from scipy import stats
from scipy.cluster.hierarchy import linkage
from scipy.spatial.distance import pdist
from datetime import datetime,timedelta

rng=np.random.default_rng(20261207)
out={}
# Independent meal grouping from explicit consumption times, including exact cutoff.
out["meals"]=[]
for times in [[1,11,71,81,141],[1,2,3,200,201,400],[],[1],[1,61,121]]:
    ipi=np.diff(times).tolist()
    runs=np.split(np.array(times),np.where(np.diff(times)>=60)[0]+1) if times else []
    meals=[r for r in runs if len(r)>=2]
    inside=sum(map(len,meals)); n=len(times)
    avg=lambda a:float(np.mean(a)) if len(a) else None
    out["meals"].append(dict(times=times,expected=dict(Meal_count=len(meals),Meal_mean_size=avg([len(r) for r in meals]),Meal_mean_duration_s=avg([r[-1]-r[0] for r in meals]),Meal_pellets_within=inside,Meal_pellets_outside=n-inside,Meal_pct_outside=100*(n-inside)/n if n else None,Meal_mean_IPI_s=avg(ipi),Meal_median_IPI_s=float(np.median(ipi)) if ipi else None)))
# Kaplan-Meier reference: explicit product limit, integrate using survival steps.
out["survival"]=[]
for durations,events in [([10,20,30,40,100],[1,1,1,1,0]),([10,10,40,80,100,100],[1,0,1,0,0,0]),([100]*5,[0]*5)]:
    for tau in [60,90]:
        s=1.; area=0.; last=1
        for t in sorted(set(durations)):
            if t>=tau:break
            area+=s*(t-last);last=t
            risk=sum(d>=t for d in durations)
            s*=1-sum(d==t and e for d,e in zip(durations,events))/risk
        area+=s*(tau-last)
        out["survival"].append(dict(intervals=[dict(duration=d,event=bool(e)) for d,e in zip(durations,events)],tau=tau,expected=dict(survival=s,rmst=area)))
out["welch"]=[]
# Null and known-effect simulated groups; also sample imbalance and unequal variance.
for i in range(120):
    a=rng.normal(0,1,12+i%5); b=rng.normal(0 if i<60 else 1.2,1+(i%3)*.5,17+i%7)
    t=stats.ttest_ind(a,b,equal_var=False); ci=t.confidence_interval()
    out["welch"].append(dict(a=a.tolist(),b=b.tolist(),effect=i>=60,expected=dict(t=float(t.statistic),df=float(t.df),p=float(t.pvalue),CI95_low=float(ci.low),CI95_high=float(ci.high))))
out["multivariate"]=[]
for n,p in [(9,4),(5,12),(40,7),(100,8)]:
    x=rng.normal(size=(n,p));z=(x-x.mean(0))/x.std(0,ddof=1)
    u,s,v=np.linalg.svd(z,full_matrices=False)
    weights=v[:2].T
    weights*=np.where(weights[np.argmax(abs(weights),axis=0),np.arange(2)]<0,-1,1)
    out["multivariate"].append(dict(matrix=x.tolist(),z=z.tolist(),variance=(100*s[:2]**2/sum(s*s)).tolist(),scores=(z@weights).tolist(),heights=linkage(pdist(z),method="average")[:,2].tolist()))
out["cosinor"]=[]
for peak in [0,3.5,12,23]:
    t=np.arange(24); y=35+12*np.cos((t-peak)*np.pi/12)
    out["cosinor"].append(dict(y=y.tolist(),expected=dict(mesor=35,range=24,peak=peak,r2=1)))
# PR runs specified directly from the design; no incomplete run in expected totals.
out["pr"]=[dict(ends=[2,3,4,5,5,6],prices=[1,1,2,2,3,4],expected=dict(Numberofblocks=6,MedianBreakPoint=4.5,MaxBreakPoint=6,PRExp_median_breakpoint_FR=2.5,PRExp_max_breakpoint_FR=4,PRExp_median_run_pellets=4.5))]
# RL simulation: known generating parameters, held-out likelihood verified from predictions.
choices=[]; q=np.array([.5,.5]);alpha=.35;beta=5.;lapse=.06;bias=.15
for i in range(1200):
    rich=(i//40)%2
    prob=lapse/2+(1-lapse)/(1+np.exp(-(beta*(q[1]-q[0])+bias)))
    side=int(rng.random()<prob); reward=int(rng.random()<(.8 if side==rich else .2))
    choices.append([side,reward,rich])
    q[side]+=alpha*(reward-q[side])
out["rl"]=dict(choices=choices,truth=dict(alpha=alpha,beta=beta,lapse=lapse,bias=bias))
Path("test-results").mkdir(exist_ok=True)
Path("test-results/extended-reference.json").write_text(json.dumps(out,allow_nan=False))
