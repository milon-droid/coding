"""Есть ли в проекте video новые версии серий, которых ещё нет в студии.
   python3 check_new.py <папка video> [--accept]   (--accept запоминает текущее состояние)"""
import json,os,re,subprocess,sys
V=sys.argv[1];ST=os.path.join(os.path.dirname(os.path.abspath(__file__)),'state.json')
g=lambda *a:subprocess.run(['git','-C',V,*a],capture_output=True,text=True).stdout.strip()
RX=re.compile(r'^projects/(popal|blackout)/remotion/src/(ep\d+|s\d+)/(timeline\.mjs|ep\d+-timeline\.json)$')
refs=[r for r in g('for-each-ref','--format=%(refname)','refs/remotes/origin').split('\n') if not r.endswith('/HEAD')]
best={}
for r in refs:
    for p in g('ls-tree','-r','--name-only',r,'projects/popal/remotion/src','projects/blackout/remotion/src').split('\n'):
        if RX.match(p):
            t,c=(g('log','-1','--format=%ct %h',r,'--',p) or '0 -').split()
            if int(t)>best.get(p,(0,))[0]:best[p]=(int(t),c,r.replace('refs/remotes/',''),g('rev-parse',f'{r}:{p}'))
old=json.load(open(ST)) if os.path.exists(ST) else {}
new={p:{**old.get(p,{}),'commit':b[1],'branch':b[2],'blob':b[3]} for p,b in sorted(best.items())}
for p,b in new.items():
    s='НОВОЕ' if p not in old else 'ИЗМЕНИЛОСЬ' if old[p]['blob']!=b['blob'] else 'без изменений'
    print(f"{s:14} {p}  {b['branch']} {b['commit']} {g('log','-1','--format=%ad %s','--date=short',b['commit'])}")
if '--accept' in sys.argv:json.dump(new,open(ST,'w'),ensure_ascii=False,indent=1)
