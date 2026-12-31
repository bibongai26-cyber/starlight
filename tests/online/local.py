# 한 기기로 하기 시험: 화면만 눌러 8판을 끝까지 (합체 방어, 스킬, 쉼터, 부활). node server.js 를 켜 두고 python3 local.py
import sys, time, random
T0=time.time()
from playwright.sync_api import sync_playwright
errs=[]; seen={}; games=0
PICK='''()=>{const c=window.__v,E=SE_ENGINE;if(!c)return null;const s=c.state,v=c.viewer;if(s.show||c.count)return null;if(document.getElementById('dialog').open)return s.phase==='over'?{over:s.result}:{close:1};if(s.phase==='over')return null;
const R=l=>l[Math.floor(Math.random()*l.length)],b=q=>[...document.querySelectorAll('#hand '+q+':not([disabled])')];
if(s.phase==='rest'){const l=b('[data-rest]').filter(x=>x.getAttribute('aria-pressed')!=='true');return s.rest.picks[v]?null:{k:'쉼터 '+(1?R(l).dataset.rest:''),q:'[data-rest]:not([disabled])'}}
if(s.phase==='team'){if(s.team.cards[v]||!s.team.need.includes(v))return null;return{k:s.team.block?'합체 방어':'합체 공격',q:'.card:not([disabled])'}}
if(v!==s.turn)return{k:'차례로',q:'[data-do=follow]'};
if(s.phase==='crisis')return{k:'부활',q:'[data-do=revive]'};if(s.phase==='scout')return{k:'정찰',q:'[data-do=arrange]'};
if(s.phase==='taunt')return{k:'도발',q:'[data-taunt]'};
if(b('[data-do=team]').length&&(s.phase==='defend'||Math.random()<.1))return{k:'합체 시작',q:'[data-do=team]'};
const own=s.players[v].hand.filter(E.usable);
if(s.phase==='defend'&&E.canDefend(s)&&!E.defensePlan(s,own.map(c=>c.id)).ok){const by={};for(const h of E.assistOptions(s))(by[h.player]=by[h.player]||[]).push({player:h.player,card:h.card.id});
let l=[[]];for(const o of Object.values(by))l=l.flatMap(x=>[x,...o.map(h=>[...x,h])]);const all=own.map(c=>c.id),win=l.find(x=>E.defensePlan(s,all,x).ok)||[],h=win.find(x=>!c.offers.some(o=>o.player===x.player));if(h)return{k:'보태기',tab:h.player,card:h.card}}
if(s.phase==='defend'){const star=own.find(E.isStar);if(star&&!E.defensePlan(s,own.filter(c=>c!==star).map(c=>c.id)).ok)return{k:'별빛으로 막기',cards:[star.id],q:'[data-do=defend]'};const set=[];for(const x of own.sort((a,b)=>b.value-a.value)){if(E.defensePlan(s,set).ok)break;set.push(x.id)}return{k:'막기',cards:set,q:'[data-do=defend]'}}
const n=own.filter(c=>c.kind!=='skill'),k=own.find(c=>c.kind==='skill');if(!n.length)return b('[data-do=pass]').length?{k:'패스',q:'[data-do=pass]'}:{k:'별빛만',cards:[k.id],q:'[data-do=play]'};
const m=R(n),set=n.filter(c=>c.value===m.value).map(c=>c.id);return{k:k?'스킬 '+k.skill:'내기',cards:k?[...set,k.id]:set,q:'[data-do=play]'}}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); g=b.new_page(viewport={'width':720,'height':1040}); g.on('pageerror',lambda e:errs.append(str(e)))
    g.add_init_script("(()=>{let r;Object.defineProperty(globalThis,'SE_HAND',{configurable:true,get:()=>r,set:x=>{const f=x.render;x.render=(el,v)=>{window.__v=v;f(el,v)};r=x}})})()")
    g.goto('http://localhost:8123/starlight/'); g.click('text=한 기기로 하기'); g.click('button.main'); games=0; idle=0
    while games<8 and idle<400 and time.time()-T0<240:
        a=g.evaluate(PICK)
        if g.locator('#stage.acting').count(): g.evaluate("document.querySelector('.scene').click()")
        if not a: idle+=1; g.wait_for_timeout(50); continue
        idle=0
        if 'over' in a: games+=1; seen['끝 '+a['over']]=seen.get('끝 '+a['over'],0)+1; g.click('#dialog [data-do=again]'); g.wait_for_timeout(200); continue
        if 'close' in a: g.click('#dialog [data-do=close]'); continue
        if 'tab' in a: g.click(f'#hand [data-tab="{a["tab"]}"]'); g.click(f'#hand [data-card="{a["card"]}"]'); g.click('#hand [data-do=follow]'); seen['보태기']=seen.get('보태기',0)+1; continue
        for c in a.get('cards',[]):
            q=g.locator(f'#hand [data-card="{c}"][aria-pressed=false]')
            if q.count(): q.click()
        q=g.locator('#hand '+a['q']); n=q.count()
        t=time.time()
        if n: q.nth(random.randrange(n)).click(); (time.time()-t>1 and print('느림',round(time.time()-t,1),a,flush=True)); seen[a['k']]=seen.get(a['k'],0)+1
        g.wait_for_timeout(30)
    last=g.evaluate("(()=>{const s=__v.state;return [s.phase,s.turn,__v.viewer,s.team,s.players.map(p=>p.hand.length)]})()"); g.screenshot(path='/tmp/stall.png'); g.click('[data-do=menu]') if not g.locator('#dialog[open]').count() else None
    if g.locator('#dialog [data-do=close]').count(): g.click('#dialog [data-do=close]')
    g.click('#stage [data-do=menu]'); g.click('#dialog [data-do=rules]'); g.screenshot(path='/tmp/rules1.png'); g.evaluate("document.getElementById('dialog').scrollTop=620"); g.screenshot(path='/tmp/rules2.png'); g.evaluate("document.getElementById('dialog').scrollTop=99999"); g.screenshot(path='/tmp/rules3.png')
    b.close()
print(games,'판',last,seen,'멈춤' if idle>=400 else '','오류',errs[:4])
sys.exit(1 if errs or games<8 else 0)
