# 여러 기기 시험: 큰 화면 1 + 손패 n. 화면을 눌러서만 한 판을 끝까지 한다
import os
import sys, json, urllib.request
from playwright.sync_api import sync_playwright
OUT=os.environ.get('SHOTS','/tmp/starlight-shots/'); os.makedirs(OUT,exist_ok=True); URL='http://localhost:8123/starlight/'
N=int(sys.argv[1]); TAG=sys.argv[2] if len(sys.argv)>2 else f'o{N}'; SHOTS='noshot' not in sys.argv
DEV={'s25':dict(viewport={'width':412,'height':785},device_scale_factor=2,is_mobile=True,has_touch=True),
     's7fe':dict(viewport={'width':1280,'height':690},device_scale_factor=1.5,is_mobile=True,has_touch=True),
     's10fe':dict(viewport={'width':720,'height':1040},device_scale_factor=1.5,is_mobile=True,has_touch=True),
     's10fe-l':dict(viewport={'width':1152,'height':610},device_scale_factor=1.5,is_mobile=True,has_touch=True),
     's25b':dict(viewport={'width':412,'height':785},device_scale_factor=2,is_mobile=True,has_touch=True)}
order={1:['s25'],3:['s25','s7fe','s10fe'],4:['s25','s7fe','s10fe','s10fe-l'],5:['s25','s7fe','s10fe','s10fe-l','s25b']}[N]
NAMES=['아빠','엄마','지우','하준','할머니']
HOSTVP={'width':1920,'height':960}
# 손패 기기 안에서, 화면에 보이는 정보만으로 무엇을 누를지 고른다
PICK='''()=>{const c=window.__v;if(!c)return null;const {state:s,viewer,offers}=c,E=SE_ENGINE;const mine=s.turn===viewer;
 const btn=k=>{const b=document.querySelector(`#hand button[data-do=${k}]`);return b&&!b.disabled};
 if(s.phase==='over')return{over:s.result};
 if(!mine){ if(!['play','defend'].includes(s.phase)||s.assisted.includes(viewer)||offers.some(o=>o.player===viewer))return null;
   const a=s.players[viewer].hand.filter(x=>x.kind==='ally');return a.length&&(c.needHelp||Math.random()<.25)?{offer:a[0].id}:null}
 const h=s.players[viewer].hand,own=h.filter(E.usable),subs=[[]];for(const x of own){for(const y of subs.slice())subs.push([...y,x])}
 const as=offers.map(o=>({player:o.player,card:o.card.id}));
 if(s.phase==='chooseNext')return{next:(viewer+1)%s.players.length};
 if(s.phase==='crisis')return{do:'revive'};
 if(s.phase==='scout')return{cards:E.scouted(s).map(x=>x.id).reverse(),do:'arrange'};
 if(s.phase==='defend'){let b=null;for(const x of subs){const d=E.defensePlan(s,x.map(q=>q.id),as);if(d.ok&&(!b||E.sum(x)<b.v))b={v:E.sum(x),x}}return b?{cards:b.x.map(q=>q.id),do:'defend'}:{wait:'help'}}
 const job=s.players[viewer].job;if(E.canUseAbility(s)&&['scout','gambler'].includes(job)&&Math.random()<.5)return{do:'ability'};
 let b=null;for(const x of subs){if(!x.length||E.playError(s,x))continue;const p=E.preview(s,x.map(q=>q.id),{assists:x[0].kind==='skill'?[]:as});const left=E.guardValue(h.filter(q=>!x.includes(q)))+E.defenseBonus(s,s.turn);
   let v=p.skill?(left<E.attackOf(E.enemyOf(s))?12:2):Math.min(p.damage,E.enemyOf(s).hp)+(p.outcome?15:0)+(p.outcome==='recruited'?10:0)+(p.active.includes('draw')?p.total*1.5:0)+Math.min(p.heal,s.discard.length)-(!p.outcome&&left<p.counter?60:0)-x.length*2;if(!b||v>b.v)b={v,x}}
 return b?{cards:b.x.map(q=>q.id),do:'play'}:{do:'pass'}}'''
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    hc=b.new_context(viewport=HOSTVP); host=hc.new_page(); host.on('pageerror',lambda e:errs.append('host '+str(e))); host.on('console',lambda m:errs.append('host '+m.text) if m.type=='error' and 'favicon' not in m.text else None)
    host.goto(URL); 
    if SHOTS: host.screenshot(path=OUT+f'{TAG}-home.png')
    host.click('[data-do=host-new]'); host.click(f'.count label:has(input[value="{N}"])'); host.click('text=방 만들기'); host.wait_for_selector('.lobby strong'); code=host.inner_text('.lobby-join strong')
    phones=[]
    for i,d in enumerate(order):
        c=b.new_context(**DEV[d]); g=c.new_page(); g.on('pageerror',lambda e,d=d:errs.append(d+' '+str(e)))
        g.add_init_script("(()=>{let r;Object.defineProperty(globalThis,'SE_HAND',{configurable:true,get:()=>r,set:x=>{const f=x.render;x.render=(el,v)=>{window.__v=v;f(el,v)};r=x}})})()")
        g.goto(URL+(f'?room={code}' if i%2==0 else ''))
        if i%2: g.click('[data-do=player-new]'); g.fill('[name=room]',code)
        g.fill('[name=name]',NAMES[i]); 
        if SHOTS and i==0: g.screenshot(path=OUT+f'{TAG}-join.png')
        g.click('text=참가'); g.wait_for_selector('.big-name'); phones.append(g)
        if SHOTS and i==min(1,N-1): host.wait_for_timeout(200); host.screenshot(path=OUT+f'{TAG}-lobby.png'); g.screenshot(path=OUT+f'{TAG}-wait.png')
    host.wait_for_selector('[data-do=host-start]:not([disabled])'); host.click('[data-do=host-start]')
    for i,g in enumerate(phones):
        g.wait_for_selector('#dialog[open]')
        if SHOTS and i==0: g.screenshot(path=OUT+f'{TAG}-job.png')
        g.click('#dialog [data-do=close]')
    # 비밀 유지: 공개 정보와 남의 손패
    raw=json.loads(urllib.request.urlopen('http://localhost:8123/__data').read())['rooms'][code]; pub=json.loads(raw['public'])
    assert 'seed' not in pub and 'rng' not in pub and isinstance(pub['deck'],int), 'leak'
    assert all('hand' not in q for q in pub['players']); assert all('suit' not in e for e in pub['enemies'][pub['enemyIndex']+1:]), 'enemy leak'
    seen=set(); steps=0; stats={}; tested=False
    def shot(k,pages):
        if SHOTS and k not in seen:
            seen.add(k); host.wait_for_timeout(350)
            for name,pg in pages: pg.screenshot(path=OUT+f'{TAG}-{k}-{name}.png')
    allp=[('host',host)]+[(order[i],phones[i]) for i in range(N)]
    shot('start',allp)
    done=None; idle=0
    while steps<900 and not done:
        moved=False
        for i,g in enumerate(phones):
            a=g.evaluate(PICK)
            if not a: continue
            if 'over' in a: done=a['over']; break
            if 'wait' in a: shot('help',allp); stats['도움 기다림']=stats.get('도움 기다림',0)+1; continue
            steps+=1; moved=True
            if 'offer' in a:
                g.click(f'#hand [data-card="{a["offer"]}"]'); stats['보태기']=stats.get('보태기',0)+1; g.wait_for_timeout(60); shot('offer',allp); continue
            if 'next' in a: shot('choose',[allp[0],allp[i+1]]); g.click(f'#hand [data-next="{a["next"]}"]')
            else:
                rev=g.evaluate('__v.rev||0')
                for c in a.get('cards',[]): 
                    if g.locator(f'#hand [data-card="{c}"]').count(): g.click(f'#hand [data-card="{c}"]')
                if a['do'] in('play','defend') and a.get('cards'): shot(a['do'],[allp[0],allp[i+1]])
                b2=g.locator(f'#hand [data-do={a["do"]}]')
                if b2.count() and b2.is_enabled(): b2.click(); stats[a['do']]=stats.get(a['do'],0)+1
            g.wait_for_timeout(70)
        ov=[(n,pg.evaluate("[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]")) for n,pg in allp]
        for n,o in ov:
            if o[0]>0 or o[1]>0: errs.append(f'넘침 {n} {o}')
        if steps>25 and not tested:
            tested=True
            before=host.inner_text('.foe'); host.reload(); host.wait_for_selector('.foe'); assert host.inner_text('.foe')==before,'큰 화면 새로고침'
            g=phones[0]; h0=g.inner_text('#hand .cards'); g.reload(); g.wait_for_selector('#hand .card, #hand .cards'); g.wait_for_selector('#dialog[open]'); g.click('#dialog [data-do=close]'); g.wait_for_timeout(200)
            print('새로고침 뒤 이어가기: 큰 화면 OK, 손패', g.inner_text('#hand .cards')==h0)
            if N>1:
                # 기기 교체: 마지막 사람의 기기가 꺼지고 다른 기기가 이어받음
                old=phones[-1]; hold=old.inner_text('#hand .cards'); old.context.close(); host.wait_for_selector('.plates .off'); shot('offline',[('host',host)])
                c=b.new_context(**DEV[order[-1]]); g=c.new_page(); g.on('pageerror',lambda e:errs.append('new '+str(e)))
                g.add_init_script("(()=>{let r;Object.defineProperty(globalThis,'SE_HAND',{configurable:true,get:()=>r,set:x=>{const f=x.render;x.render=(el,v)=>{window.__v=v;f(el,v)};r=x}})})()")
                g.goto(URL+f'?room={code}'); g.fill('[name=name]','새기기'); g.click('text=참가'); g.wait_for_selector('[data-claim]'); g.screenshot(path=OUT+f'{TAG}-claim.png'); g.click('[data-claim]'); g.wait_for_selector('#dialog[open]'); g.click('#dialog [data-do=close]'); g.wait_for_timeout(200)
                print('기기 교체 뒤 같은 손패', g.inner_text('#hand .cards')==hold); phones[-1]=g; allp[-1]=(order[-1],g)
        if not moved:
            idle+=1; host.wait_for_timeout(80)
            if idle>120: errs.append('멈춤 '+json.dumps([g.evaluate(PICK) for g in phones],ensure_ascii=False)); break
        else: idle=0
    host.wait_for_timeout(1300); shot('over',[allp[0],allp[1]])
    if done:
        phones[-1].click('#hand [data-do=again]'); phones[0].wait_for_selector('#dialog[open]'); print('손패에서 새 게임 OK, 큰 화면 창 닫힘', not host.evaluate("document.getElementById('dialog').open"))
        phones[0].click('#dialog [data-do=close]')
    host.click('#stage [data-do=menu]'); host.click('#dialog [data-do=host-close]'); host.wait_for_selector('[data-do=host-new]'); host.wait_for_timeout(300)
    if N: phones[0].wait_for_timeout(200); print('방 닫은 뒤 손패:', phones[0].inner_text('body')[:60].replace('\n',' / '))
    print('방 삭제됨', code not in json.loads(urllib.request.urlopen('http://localhost:8123/__data').read()).get('rooms',{}))
    b.close()
den=json.loads(urllib.request.urlopen('http://localhost:8123/__denied').read())
print(N,'명',done,'행동',steps,stats,'오류',errs[:6],'거부',den[-3:])
