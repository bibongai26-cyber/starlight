# 손패 기기의 모든 크기와 카드 수(1~9장, 쉼터의 스킬 카드는 한도를 넘어 받는다)에서 카드와 버튼이 서로 덮지 않고 화면 안에 있는지 검사. 서버 없이 실행
import os
from playwright.sync_api import sync_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..')
SIZES={'S25U 세로':[(412,700),(412,785),(412,891),(384,740)],'S25U 가로':[(891,340),(891,412)],'S7 FE':[(1280,690),(1280,740),(1280,800),(800,1130),(800,1280)],'S10 FE':[(1152,610),(1152,660),(1152,720),(720,1040),(720,1152)]}
JS='''([n,players,mode,all_])=>{const S=SE_ENGINE.createGame(SE_CONFIG,{players,seed:5,length:7,jobs:['mage','shaman','scout','alchemist','gambler'].slice(0,players)});
 const all=[...S.players.flatMap(p=>p.hand),...S.deck];const v=S.turn;const own=all.filter(c=>c.kind!=='ally');S.players[v].hand=all.slice(0,n);
 if(mode==='defend'){S.phase='defend';S.players[v].hand=own.slice(0,n)}
 if(mode==='wall'){S.phase='team';S.team={block:true,need:[...S.players.keys()],cards:{}}}
 if(mode==='rest'){S.phase='rest';S.rest={picks:{[(v+1)%players]:'token'}}}
 if(mode==='effects'){const kinds=['taunt','weaken','draw','combo','heal'];S.players[v].hand=[...kinds.map((effect,i)=>({id:'fx'+i,kind:'special',suit:Object.keys(SE_CONFIG.suits)[i],value:8,effect})),{id:'fxs',kind:'skill',skill:'boomerang',suit:null,value:0},...own].slice(0,n)}
 const picked=mode==='effects'?S.players[v].hand.slice(0,6).map(c=>c.id):mode==='picked'?S.players[v].hand.filter(c=>c.kind!=='ally').map(c=>c.id):[];
 const el=document.getElementById('hand');SE_MAIN.game('hand');
 SE_HAND.render(el,{state:S,config:SE_CONFIG,viewer:v,picked,plan:picked.length?SE_ENGINE.preview(S,[picked[0]]):null,defense:mode==='defend'?SE_ENGINE.defensePlan(S,[]):null,helpers:[],suit:null,mode:null,online:true,all:all_,offers:['play','wall','rest'].includes(mode)?[]:[{player:(v+1)%players,type:'number'},{player:(v+2)%players,type:'effect'}],fresh:[],needHelp:mode==='defend',waiting:false});
 const bad=[];for(const q of el.querySelectorAll('.card,.actions button,.tabs button,.me button,.assists>span,.about p')){const r=q.getBoundingClientRect();if(!r.width)continue;const x=r.x+r.width/2,y=r.y+r.height/2;const name=q.className+' '+q.innerText.trim().slice(0,8);
  if(r.left<-1||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1)bad.push('밖 '+name);
  for(const f of [.15,.5,.85]){const t=document.elementFromPoint(x,r.y+r.height*f);if(!q.disabled&&t&&!q.contains(t)&&!t.closest('.card i')){bad.push('덮임 '+name+' ← '+(t.className.baseVal??t.className));break}}}
 const rows=new Set([...el.querySelectorAll('.card:not(.picked)')].map(c=>Math.round(c.offsetTop))).size;
 return {bad,over:document.documentElement.scrollHeight-innerHeight,rows,w:Math.round(el.querySelector('.card').getBoundingClientRect().width)}}'''
total=fail=0
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'))
    for dev,sizes in SIZES.items():
        for w,h in sizes:
            g=b.new_page(viewport={'width':w,'height':h}); g.goto('file://'+os.path.abspath(ROOT)+'/index.html')
            for n in range(1,10):
                for mode,players in [(m,k) for m in ('play','picked','effects','defend','wall','rest') for k in (3,5)]: # 5명은 테스트 플레이 화면으로
                    r=g.evaluate(JS,[n,players,mode,players==5]); g.wait_for_timeout(230 if mode in ('picked','effects') else 0); total+=1
                    if r['bad'] or r['over']>0: fail+=1; print(dev,f'{w}x{h}',f'{n}장',mode,'테스트' if players==5 else '',r['rows'],'줄',r['bad'][:3],'넘침',r['over'])
            g.close()
    b.close()
print(total,'가지 중 문제',fail)
