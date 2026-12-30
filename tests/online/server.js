// 시험용 서버: 진짜 Firebase SDK 가 붙는 작은 Realtime Database (보안 규칙은 targaryen 으로 검사) + 정적 파일
const http=require('http'),fs=require('fs'),path=require('path'),WS=require('ws'),targaryen=require('targaryen');
const ROOT=path.join(__dirname,'../..'), PORT=8123;
const rules=JSON.parse(fs.readFileSync(ROOT+'/database.rules.json','utf8'));
let data={}; const denied=[];
const parts=p=>p.split('/').filter(Boolean);
const get=p=>{let v=data;for(const k of parts(p)){if(v==null||typeof v!=='object')return null;v=v[k];}return v===undefined?null:v};
const clean=v=>{if(v&&typeof v==='object'){const o={};for(const[k,x]of Object.entries(v)){const y=clean(x);if(y!==null)o[k]=y}return Object.keys(o).length?o:null}return v===undefined?null:v};
const set=(p,v)=>{const k=parts(p);v=clean(v);if(!k.length){data=v||{};return}const rec=(o,i)=>{o=o&&typeof o==='object'?{...o}:{};if(i===k.length-1){if(v===null)delete o[k[i]];else o[k[i]]=v}else{const c=rec(o[k[i]],i+1);if(c)o[k[i]]=c;else delete o[k[i]]}return Object.keys(o).length?o:null};data=rec(data,0)||{}};
const sv=v=>v&&typeof v==='object'?(v['.sv']==='timestamp'?Date.now():Object.fromEntries(Object.entries(v).map(([k,x])=>[k,sv(x)]))):v;
const db=()=>targaryen.database(rules,data,Date.now());
const conns=new Set();
const under=(a,b)=>{a=parts(a);b=parts(b);return b.every((x,i)=>a[i]===x)}; // a 가 b 아래(또는 같음)
function broadcast(p){for(const c of conns)for(const L of c.listens){if(under(p,L))c.push('d',p,get(p));else if(under(L,p))c.push('d',L,get(L))}}
function allowed(auth,kind,p,v){try{const r=kind==='read'?db().as(auth).read(p):kind==='write'?db().as(auth).write(p,v,{now:Date.now()}):db().as(auth).update(p,v,{now:Date.now()});if(!r.allowed)denied.push({kind,p,uid:auth&&auth.uid});return r.allowed}catch(e){console.error('RULE ERR',kind,p,e.message);return false}}
const server=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');let f=decodeURIComponent(u.pathname);if(f==='/__denied'){r.end(JSON.stringify(denied));return}if(f==='/__data'){r.end(JSON.stringify(data));return}
 if(f.startsWith('/starlight'))f=f.slice(10)||'/';if(f==='/')f='/index.html';
 if(f==='/js/firebase-config.js'){r.setHeader('content-type','text/javascript');r.end(`globalThis.SE_FIREBASE={config:{apiKey:'x',projectId:'demo',databaseURL:'http://localhost:${PORT}?ns=demo'},emulator:{host:'localhost',port:${PORT}}};`);return}
 fs.readFile(path.join(ROOT,path.normalize(f)),(e,b)=>{if(e){r.statusCode=404;r.end();return}const t={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp',woff2:'font/woff2'}[f.split('.').pop()];if(t)r.setHeader('content-type',t);r.end(b)})});
new WS.Server({server}).on('connection',ws=>{
 const c={listens:[],auth:null,onDis:[],push:(a,p,d)=>ws.readyState===1&&ws.send(JSON.stringify({t:'d',d:{a,b:{p:parts(p).join('/'),d}}}))};conns.add(c);
 ws.send(JSON.stringify({t:'c',d:{t:'h',d:{ts:Date.now(),v:'5',h:`localhost:${PORT}`,s:Math.random().toString(36)}}}));
 let need=0,buf='';
 ws.on('message',m=>{m=m.toString();if(need>0){buf+=m;if(--need)return;m=buf;buf=''}else if(/^\d{1,6}$/.test(m)){need=Number(m);return}
  const msg=JSON.parse(m);if(msg.t!=='d')return;const{r,a,b}=msg.d;const reply=(s,d)=>ws.send(JSON.stringify({t:'d',d:{r,b:{s,d:d===undefined?'':d}}}));const no=()=>reply('permission_denied','Permission denied');
  const p=b&&b.p!==undefined?'/'+parts(b.p).join('/'):null;
  if(a==='auth'||a==='gauth'){try{const pl=JSON.parse(Buffer.from(b.cred.split('.')[1],'base64').toString());c.auth={uid:pl.sub,provider:'anonymous',token:{sub:pl.sub}};reply('ok',{auth:c.auth})}catch(e){reply('invalid_token','x')}}
  else if(a==='q'){if(!allowed(c.auth,'read',p))return no();c.listens.push(p);c.push('d',p,get(p));reply('ok',{})}
  else if(a==='g'){if(!allowed(c.auth,'read',p))return no();reply('ok',get(p))}
  else if(a==='n'){const i=c.listens.indexOf(p);if(i>=0)c.listens.splice(i,1);reply('ok','')}
  else if(a==='p'){const v=sv(b.d);if(!allowed(c.auth,'write',p,v))return no();set(p,v);broadcast(p);reply('ok','')}
  else if(a==='m'){const v=sv(b.d);if(!allowed(c.auth,'update',p,v))return no();for(const[k,x]of Object.entries(v))set(p+'/'+k,x);for(const k of Object.keys(v))broadcast(p+'/'+k);reply('ok','')}
  else if(a==='o'){c.onDis.push([p,b.d]);reply('ok','')}
  else if(a==='om'){for(const[k,x]of Object.entries(b.d))c.onDis.push([p+'/'+k,x]);reply('ok','')}
  else if(a==='oc'){c.onDis=c.onDis.filter(([q])=>!under(q,p));reply('ok','')}
  else reply('ok','')});
 ws.on('close',()=>{conns.delete(c);for(const[p,v]of c.onDis){const x=sv(v);if(allowed(c.auth,'write',p,x)){set(p,x);broadcast(p)}}});
});
server.listen(PORT,()=>console.log('ready'));
