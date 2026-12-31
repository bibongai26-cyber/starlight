# 연출과 효과음 시험: 소리 파일이 모두 있는지, 연출 중 새로고침·되돌리기·건너뛰기·나가기, 이겨서 끝나는 장면
# node server.js 를 켜 두고 python3 show.py
import json, os, re, sys, time
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); src=open(os.path.join(HERE,'play.py'),encoding='utf-8').read()
RELAY=False
exec(re.search(r'^PEER=.*?^HOOK=.*?$',src,re.S|re.M).group(0))
URL='http://localhost:8123/starlight/'; errs=[]; bad=[]
def check(name,ok): print(('OK  ' if ok else '실패 ')+name); ok or bad.append(name)
# 저장된 판을 고친다: 차례인 사람이 카드 한 장으로 끝낼 수 있게
EDIT='''(f)=>{const k='starlight/host/v4',s=JSON.parse(localStorage.getItem(k)),g=s.g.state;(new Function('s',f))(g);g.phase='play';s.time=Date.now();window.__saved=JSON.stringify(s)}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'))
    hc=b.new_context(viewport={'width':1920,'height':960}); host=hc.new_page(); host.add_init_script(PEER); host.on('pageerror',lambda e:errs.append('host '+str(e))); host.on('response',lambda r:bad.append(r.url) if r.status>=400 and 'sound' in r.url else None)
    host.goto(URL); host.click('[data-do=host-new]'); host.click('[value=test]'); host.wait_for_selector('.lobby strong'); code=host.inner_text('.lobby-join strong')
    c=b.new_context(viewport={'width':412,'height':785},is_mobile=True,has_touch=True); g=c.new_page(); g.on('pageerror',lambda e:errs.append('phone '+str(e))); g.add_init_script(HOOK); g.goto(URL+f'?room={code}'); g.click('text=참가'); g.wait_for_selector('.big-name')
    host.click('[data-do=host-start]'); g.wait_for_selector('#dialog[open]'); g.click('#dialog [data-do=close]')
    host.wait_for_function("SE_SOUND.ready()===Object.values(SE_SOUND.files).reduce((a,n)=>a+n,0)",timeout=20000); check('효과음 %d개를 모두 받음'%host.evaluate('SE_SOUND.ready()'),True)
    check('손패 기기는 필요한 것만 받음 (%d개)'%g.evaluate('SE_SOUND.ready()'),5<g.evaluate('SE_SOUND.ready()')<30)
    calm=lambda: (host.wait_for_selector('#stage:not(.acting)',timeout=20000), g.wait_for_function('!__v.state.show',timeout=5000), g.wait_for_timeout(150))
    def load(f): # 판을 고쳐 이어하기
        host.evaluate(EDIT,f); v=host.evaluate('__saved'); host.evaluate("window.onbeforeunload=null"); host.goto(URL+'css/style.css'); host.evaluate("(v)=>localStorage.setItem('starlight/host/v4',v)",v); host.goto(URL); host.wait_for_selector('.plates'); host.wait_for_function("!document.querySelector('.plates .off')",timeout=30000); host.mouse.click(5,5); calm(); g.click('#hand .tabs .now') if g.locator('#hand .tabs .now').count() else None
    def play(i=0): g.click(f'#hand [data-card="{g.evaluate(f"__v.state.players[__v.state.turn].hand.filter(c=>c.kind===`normal`)[{i}].id")}"]'); g.click('#hand [data-do=play]')
    HANDS="const all=[...s.deck,...s.players.flatMap(p=>p.hand)].filter(c=>c.kind==='normal');s.players.forEach((p,i)=>{p.job='bard';p.hand=all.splice(0,5)});"
    load(HANDS+"s.enemyIndex=2;s.enemies[2].prank=null;s.enemies[2].hp=s.enemies[2].maxHp=40;")
    turns=g.evaluate('__v.state.stats.turns'); play(); g.wait_for_function('__v.state.show===true',timeout=3000); check('연출 중 손패 안내',"큰 화면" in g.inner_text('#hand .prompt')); check('낸 카드는 바로 손에서 빠짐',g.evaluate('__v.state.players[__v.viewer].hand.length')==4)
    check('연출이 끝나기 전에는 결과를 모름',g.evaluate('__v.state.stats.turns')==turns); t=time.time(); calm(); check('연출 뒤 새 상황 (%.1f초)'%(time.time()-t),g.evaluate('__v.state.stats.turns')==turns+1)
    # 되돌리기: 연출 도중
    host.click('[data-do=undo]'); calm(); check('되돌리기',g.evaluate('__v.state.stats.turns')==turns)
    play(); host.wait_for_selector('#stage.acting'); host.wait_for_timeout(400); host.evaluate("document.querySelector('[data-do=undo]:not([disabled])')?.click()"); host.wait_for_timeout(500); calm(); check('연출 도중 되돌리기 뒤에도 조작됨',g.evaluate('__v.state.phase') in ('play','defend')); check('날던 카드가 남지 않음',host.evaluate("document.querySelectorAll('#fly > *').length")==0)
    # 건너뛰기
    load(HANDS+"s.enemyIndex=2;s.enemies[2].prank=null;s.enemies[2].hp=s.enemies[2].maxHp=40;"); play(); host.wait_for_selector('#stage.acting'); t=time.time(); host.mouse.click(960,400); calm(); check('전장을 눌러 건너뛰기 (%.1f초)'%(time.time()-t),time.time()-t<1.2)
    # 연출 도중 나갔다 돌아오기
    load(HANDS+"s.enemyIndex=2;s.enemies[2].prank=null;s.enemies[2].hp=s.enemies[2].maxHp=40;"); play(); host.wait_for_selector('#stage.acting'); g.reload(); g.wait_for_selector('#dialog[open]',timeout=20000); g.click('#dialog [data-do=close]'); host.wait_for_selector('.pause',state='detached',timeout=20000); calm(); check('연출 도중 손패 새로고침',g.evaluate('__v.state.phase') in ('play','defend'))
    # 연출 도중 큰 화면 새로고침
    load(HANDS+"s.enemyIndex=2;s.enemies[2].prank=null;s.enemies[2].hp=s.enemies[2].maxHp=40;"); play(); host.wait_for_selector('#stage.acting'); host.reload(); host.wait_for_selector('.plates'); host.wait_for_function("!document.querySelector('.plates .off')",timeout=30000); calm(); check('연출 도중 큰 화면 새로고침',g.evaluate('__v.state.phase') in ('play','defend'))
    # 승리
    load(HANDS+"const n=s.enemies.length-1;s.enemyIndex=n;s.enemies.forEach((e,i)=>{if(i<n)e.outcome='defeated'});s.enemies[n].hp=1;"); play(); host.wait_for_selector('#dialog[open]',timeout=20000); check('승리 장면 뒤 결과 창','원정 성공' in host.inner_text('#dialog')); check('승리 소리',{'defeat-boss','win','firework'}<=set(host.evaluate('SE_SOUND.heard'))); check('손패도 끝남',g.evaluate('__v.state.result')=='win'); host.screenshot(path='/tmp/win.png')
    host.click('#dialog [data-do=undo]'); calm()
    # 막아 보고 쓰러진 뒤 부활: 처음에는 부활 버튼이 없고, 막기를 누른 뒤에 나온다
    load(HANDS+"s.enemyIndex=2;s.reviveTokens=1;const e=s.enemies[2];e.prank=null;e.hp=e.maxHp=99;e.baseAtk=99;e.weakened=0;"); play(); g.wait_for_function("__v.state.phase==='defend'",timeout=20000); calm()
    check('못 막는 반격도 막기부터',g.locator('#hand [data-do=defend]').is_enabled() and not g.locator('#hand [data-do=revive]').count())
    g.click('#hand [data-do=defend]'); g.wait_for_function('__v.short',timeout=5000); check('합체 방어를 권함','합체' in host.inner_text('.banner') and g.locator('#hand .ability.call').count()==1); check('힘이 남았으면 한 번 알려 줌','모자라다' in g.inner_text('#hand .prompt') and '모자라다' in host.inner_text('.banner')); g.click('#hand [data-do=defend]'); host.wait_for_timeout(1300); host.screenshot(path='/tmp/broken.png')
    g.wait_for_selector('#hand [data-do=revive]',timeout=20000); host.wait_for_timeout(500); check('쓰러진 뒤 부활 버튼','쓰러졌다' in host.inner_text('.banner')); host.screenshot(path='/tmp/fallen.png'); g.screenshot(path='/tmp/fallen-hand.png'); check('쓰러지는 소리',{'crash','fallen'}<=set(host.evaluate('SE_SOUND.heard')))
    g.click('#hand [data-do=revive]'); calm(); check('부활',g.evaluate('__v.state.reviveTokens')==0 and g.evaluate('__v.state.phase') in ('play','defend'))
    # 쉼터: 중간보스를 물리치고 모두 고르기
    load(HANDS+"const m=s.enemies[2];s.enemyIndex=2;m.tier='fallen';m.tierName='타락자';m.rest=true;m.prank=null;m.hp=1;s.reviveTokens=0;"); play(); g.wait_for_selector('#hand [data-rest]',timeout=20000); calm(); host.screenshot(path='/tmp/rest.png'); g.screenshot(path='/tmp/rest-hand.png')
    for k in ('hand','token','skill','token'): g.click(f'#hand [data-rest={k}]'); g.wait_for_timeout(250)
    host.wait_for_timeout(1500); host.screenshot(path='/tmp/rest-go.png'); calm(); check('쉼터에서 고른 것을 받고 다음 적으로',g.evaluate('[__v.state.enemyIndex,__v.state.reviveTokens,__v.state.rest]')==[3,1,None]); check('쉼터 소리','shelter' in host.evaluate('SE_SOUND.heard'))
    # 합체 방어: 모두 한 장씩 골라 막고, 남은 반격은 평소처럼
    BIG="s.enemyIndex=2;const e=s.enemies[2];e.prank=null;e.hp=e.maxHp=99;e.weakened=0;s.blocked=0;s.teamTokens=2;s.players.forEach(p=>{p.job='rogue'});"
    def wall(atk,name):
        load(HANDS+BIG+f"e.baseAtk={atk};s.players.forEach((p,i)=>p.hand.forEach((c,j)=>{{c.value=8}}));"); play(); g.wait_for_function("__v.state.phase==='defend'",timeout=20000); calm()
        g.click('#hand [data-do=team]'); g.wait_for_function("__v.state.phase==='team'",timeout=5000); g.wait_for_timeout(500); host.screenshot(path=f'/tmp/wall-{name}-0.png'); g.screenshot(path=f'/tmp/wall-{name}-hand.png')
        for _ in range(4): g.wait_for_timeout(200); g.click('#hand .card:not([disabled])')
        host.wait_for_selector('#stage.acting',timeout=9000); host.wait_for_timeout(1300); host.screenshot(path=f'/tmp/wall-{name}-1.png'); host.wait_for_timeout(900); host.screenshot(path=f'/tmp/wall-{name}-2.png'); calm(); g.wait_for_timeout(200)
    wall(30,'some'); check('합체 방어로 20을 막고 10이 남음',g.evaluate('[__v.state.phase,SE_ENGINE.counterOf(__v.state),__v.state.teamTokens,__v.state.enemies[2].hp>70]')==['defend',10,1,True]); check('큰 화면에도 남은 공격',host.inner_text('.atk').split()[0]=='10'); host.screenshot(path='/tmp/wall-left.png')
    wall(18,'all'); check('다 막으면 다음 차례',g.evaluate('[__v.state.phase,__v.state.blocked,__v.state.teamTokens]')==['play',0,1]); check('합체 방어 소리','wall' in host.evaluate('SE_SOUND.heard'))
    host.click('[data-do=undo]'); calm(); check('되돌리면 합체하기 전의 막기로',g.evaluate('[__v.state.phase,__v.state.teamTokens]')==['defend',2])
    # 스킬 카드: 무지개와 부메랑, 약화
    def skill(name,extra=''):
        load(HANDS+BIG+"e.baseAtk=9;e.suit='fire';s.players[s.turn].hand=[{id:'k',kind:'skill',skill:'"+name+"',suit:null,value:0},{id:'x1',kind:'normal',suit:'wind',value:7},{id:'x2',kind:'special',suit:'water',value:7,effect:'weaken'},{id:'x3',kind:'normal',suit:'earth',value:4}];"+extra)
    skill('rainbow'); g.click('#hand [data-card=k]'); check('무지개만으로는 못 냄',g.locator('#hand [data-do=play]').is_disabled() and '함께' in g.inner_text('#hand .prompt'))
    g.click('#hand [data-card=x1]'); g.click('#hand [data-card=x2]'); g.screenshot(path='/tmp/rainbow-hand.png'); check('무지개: 모두 ▲, 피해 21',g.locator('#hand .card.picked i.strong').count()==2 and '21' in g.inner_text('#hand .prompt'))
    g.click('#hand [data-do=play]'); host.wait_for_selector('#stage.acting'); host.wait_for_timeout(900); host.screenshot(path='/tmp/rainbow-1.png'); host.wait_for_timeout(650); host.screenshot(path='/tmp/rainbow-2.png'); host.wait_for_timeout(750); host.screenshot(path='/tmp/weaken.png'); calm(); check('무지개 피해',g.evaluate('99-__v.state.enemies[2].hp')==21); check('약화',g.evaluate('SE_ENGINE.counterOf(__v.state)')==6 and {'rainbow','weaken'}<=set(host.evaluate('SE_SOUND.heard')))
    skill('boomerang'); [g.click(f'#hand [data-card={c}]') for c in ('k','x1','x2')]; g.click('#hand [data-do=play]'); host.wait_for_selector('#stage.acting'); host.wait_for_timeout(500); host.screenshot(path='/tmp/boomerang-1.png'); host.wait_for_function("SE_SOUND.heard.filter(x=>x==='boomerang').length>1",timeout=9000); host.wait_for_timeout(380); host.screenshot(path='/tmp/boomerang-2.png'); calm(); check('부메랑: 낸 카드가 손으로',g.evaluate("__v.state.players[__v.state.turn].hand.map(c=>c.id).sort().join()")=='x1,x2,x3')
    # 별빛: 낼 때는 반격 없이 바로 다음 사람, 막을 때는 공격을 모두 지우고 다음 사람. 고른 효과의 설명
    skill('wild'); t=g.evaluate('__v.state.turn'); g.click('#hand [data-card=x2]'); check('약화 설명','약화' in g.inner_text('#hand .about') and '-3' in g.inner_text('#hand .about')); g.click('#hand [data-card=k]'); check('별빛 설명','반격 없이' in g.inner_text('#hand .about')); g.screenshot(path='/tmp/about.png')
    g.click('#hand [data-do=play]'); g.wait_for_function(f"__v.state.phase==='play'&&__v.state.turn==={(t+1)%4}&&!__v.state.show",timeout=20000); check('별빛으로 내면 바로 다음 차례',g.evaluate('99-__v.state.enemies[2].hp')==11)
    skill('wild',"e.baseAtk=99;"); t=g.evaluate('__v.state.turn'); g.click('#hand [data-card=x3]'); g.click('#hand [data-do=play]'); g.wait_for_function("__v.state.phase==='defend'&&!__v.state.show",timeout=20000); g.click('#hand [data-do=defend]'); g.wait_for_function('__v.short',timeout=5000); check('별빛이 있다고 알려 줌','별빛이 있다' in g.inner_text('#hand .prompt'))
    g.click('#hand [data-card=k]'); g.click('#hand [data-card=x1]'); check('막을 때의 별빛 설명','모두 막' in g.inner_text('#hand .about') and '모두 막기' in g.inner_text('#hand .prompt')); g.click('#hand [data-do=defend]'); host.wait_for_selector('#stage.acting'); host.wait_for_timeout(750); host.screenshot(path='/tmp/star-block.png'); calm(); check('별빛으로 막으면 다음 차례',g.evaluate('[__v.state.phase,__v.state.turn]')==['play',(t+1)%4] and 'star' in host.evaluate('SE_SOUND.heard'))
    # 부활: 다른 사람들도 한 장씩
    load(HANDS+BIG+"e.baseAtk=99;s.teamTokens=0;s.players.forEach((p,i)=>{if(i!==s.turn)p.hand.length=i===(s.turn+1)%4?s.rules.handLimit:2});s.players[(s.turn+1)%4].hand=all.splice(0,s.rules.handLimit);"); n0=g.evaluate('__v.state.players.map(p=>p.hand.length)'); t0=g.evaluate('__v.state.turn')
    play(); g.wait_for_function("__v.state.phase==='defend'",timeout=20000); calm(); g.click('#hand [data-do=defend]'); g.wait_for_function('__v.short||__v.state.show',timeout=5000)
    if g.evaluate('!!__v.short'): g.click('#hand [data-do=defend]')
    g.wait_for_selector('#hand [data-do=revive]',timeout=20000); calm(); g.click('#hand [data-do=revive]'); host.wait_for_selector('#stage.acting'); host.wait_for_timeout(2100); host.screenshot(path='/tmp/revive.png'); calm()
    lim=g.evaluate('__v.state.rules.handLimit'); check('부활한 사람은 가득, 나머지는 +1, 가득 찬 사람은 그대로',g.evaluate('__v.state.players.map(p=>p.hand.length)')==[lim if i in (t0,(t0+1)%4) else n0[i]+1 for i in range(4)])
    # 소리 끄기는 기억된다
    host.click('.bar [data-do=sound]'); check('소리 끄기',host.evaluate("JSON.parse(localStorage.getItem('starlight/sound')).on")==False); host.click('.bar [data-do=sound]')
    b.close()
print('문제',bad,'오류',errs[:5]); sys.exit(1 if bad or errs else 0)
