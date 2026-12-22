"""Автопроверка озвучки: звук реплик против сценария.
   python voicecheck.py <script.json из базы> <mp3.zip> <out.json> [--asr готовый.json]
   Нужны ffmpeg, faster-whisper, num2words, numpy. Это подсказка, а не приговор."""
import difflib,json,re,subprocess,sys
import numpy as np
from num2words import num2words
SR=16000
def pcm(b):return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i','-','-ac','1','-ar',str(SR),'-f','f32le','-'],input=b,capture_output=True).stdout,np.float32)
def num(t):
    t=re.sub(r'(\d{1,2})[:.\-](\d{2})\b',r'\1 \2',t)
    return re.sub(r'\d+',lambda m:' '.join(num2words(int(x),lang='ru') for x in ([m[0]] if m[0][0]!='0' or m[0]=='0' else ['0',m[0].lstrip('0') or '0'])),t)
MAP=str.maketrans('оеэёыяюбвгджз','аииииауптктшс'.replace('птктшс','пфктшс'))
def phon(t):
    t=re.sub(r'\([^)]*\)','',num(t.lower().replace('*','')).replace('\u0301','').replace('+',''))
    t=t.replace('the smiths','смис').replace('wi-fi','вайфай')
    return re.sub(r'(.)\1+',r'\1',re.sub(r'[^а-я]','',t).translate(MAP).translate({ord(c):None for c in 'ьъй'}))
def missed(t,h,th=.35):
    """слова сценария, которых не слышно: доля букв слова, нашедших место в услышанном"""
    full='';sp=[]
    for w in re.split(r'[\s\-—]+',re.sub(r'\([^)]*\)','',t)):
        p=phon(w)
        if len(p)>=3:sp.append((w.strip('.,!?…«»:;'),len(full),len(full)+len(p)));full+=p
    cov=[0]*len(full)
    for b in difflib.SequenceMatcher(None,full,phon(h),False).get_matching_blocks():
        if b.size>1:cov[b.a:b.a+b.size]=[1]*b.size
    return [w for w,a,b in sp if b-a>=4 and sum(cov[a:b])/(b-a)<=th]
def shape(x):
    w=SR//100;n=len(x)//w
    if n<5:return None
    r=np.sqrt((x[:n*w].reshape(n,w)**2).mean(1));th=max(r.max()*.06,.0015);on=np.where(r>=th)[0];a,b=on[0],on[-1];gap=mx=at=0
    for i in range(a,b+1):
        if r[i]<th:
            gap+=1
            if gap>mx:mx,at=gap,i-gap+1
        else:gap=0
    return {'db':20*np.log10(np.sqrt((r[on]**2).mean())),'gap':mx/100,'at':(at)/100}
def main():
    s=json.load(open(sys.argv[1]));z=open(sys.argv[2],'rb').read();L=s['text'].split('\n');asr=json.load(open(sys.argv[5])) if len(sys.argv)>5 else None
    m=None
    if asr is None:
        from faster_whisper import WhisperModel
        m=WhisperModel('small',compute_type='int8',cpu_threads=4)
    R=[]
    for i,md in sorted(s['media'].items(),key=lambda x:int(x[0])):
        a=md.get('a')
        if not a:continue
        who,text=(L[int(i)].split(':',1)+[''])[:2];x=pcm(z[a[0]:a[0]+a[1]])
        h=asr[i] if asr else ' '.join(q.text for q in m.transcribe(x,language='ru',beam_size=3)[0])
        R.append({'idx':int(i),'sig':f'{a[2]}:{a[1]}','who':who.strip(),'text':text.strip(),'h':h.strip(),'sim':difflib.SequenceMatcher(None,phon(text),phon(h),False).ratio(),**(shape(x) or {})})
    who={}
    for r in R:who.setdefault(r['who'],[]).append(r.get('db',-20))
    out=[]
    for r in R:
        t=[]
        ms=missed(r['text'],r['h'])
        if ms and r['sim']>=.7:t.append('не слышно: '+', '.join(f'«{w}»' for w in ms[:3]))
        if r['sim']<.7:t.append(f"слышится «{r['h']}»")
        if r.get('gap',0)>=.8:t.append(f"длинная пауза {r['gap']:.1f} с внутри реплики".replace('.',','))
        if len(who[r['who']])>=4:
            d=r['db']-float(np.median(who[r['who']]))
            if abs(d)>=6:t.append(f"{'громче' if d>0 else 'тише'} обычного для героя на {abs(d):.0f} дБ")
        if t:out.append({'idx':r['idx'],'sig':r['sig'],'text':'; '.join(t)+'.','sim':round(r['sim'],2)})
    json.dump(out,open(sys.argv[3],'w'),ensure_ascii=False,indent=1)
    for o in out:print(o['idx'],o['sim'],o['text'],'| в сценарии:',L[o['idx']][:70])
    print(len(R),'реплик, подозрительных',len(out))
if __name__=='__main__':main()
