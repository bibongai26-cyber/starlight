// 보안 규칙 검사
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),t=require('targaryen');
const rules=JSON.parse(fs.readFileSync(require('path').join(__dirname,'../../database.rules.json'),'utf8'));
const now=1.8e12,room={host:'H',at:now-1000,alive:true,public:'{}',private:{A:'{"hand":1}',B:'{}'},members:{A:{name:'가',online:true,at:now-500},B:{name:'나',online:true,at:now-400}},actions:{x:{uid:'A',body:'{}'}}};
const db=t.database(rules,{rooms:{1234:room}},now);
const as=u=>db.as(u?{uid:u}:null);
const w=(u,p,v)=>as(u).write('/rooms/'+p,v,{now}).allowed, r=(u,p)=>as(u).read('/rooms/'+p).allowed, up=(u,p,v)=>as(u).update('/rooms/'+p,v,{now}).allowed;
test('손패는 본인과 방장만',()=>{assert.ok(r('A','1234/private/A'));assert.ok(r('H','1234/private/A'));assert.ok(!r('B','1234/private/A'));assert.ok(!r(null,'1234/private/A'));assert.ok(!r('B','1234/private'));assert.ok(!r('A','1234'));assert.ok(!r('A',''))});
test('공개 정보는 로그인한 사람 모두 읽고 방장만 씀',()=>{assert.ok(r('Z','1234/public'));assert.ok(!r(null,'1234/public'));assert.ok(!w('A','1234/public','x'));assert.ok(w('H','1234/public','x'));assert.ok(!w('A','1234/private/A','x'))});
test('방장: 한꺼번에 보내기, 방 지우기',()=>{assert.ok(up('H','1234',{public:'a','private/A':'b','private/B':null}));assert.ok(!up('A','1234',{public:'a'}));assert.ok(w('H','1234',null));assert.ok(!w('A','1234',null))});
test('방 만들기: 쓰는 번호는 못 뺏고, 12시간 지난 방은 가능',()=>{const n={host:'N',at:now,alive:true};assert.ok(w('N','5678',n));assert.ok(!w('N','1234',n));assert.ok(!w('N','5678',{...n,host:'H'}));assert.ok(!w('N','abcd',n));assert.ok(!w(null,'5678',n));
 const old=t.database(rules,{rooms:{1234:{...room,at:now-5e7}}},now);assert.ok(old.as({uid:'N'}).write('/rooms/1234',n,{now}).allowed)});
test('참가: 자기 것만, 있는 방에만',()=>{const m={name:'다',online:true,at:now};assert.ok(w('C','1234/members/C',m));assert.ok(!w('C','1234/members/A',m));assert.ok(!w('C','9999/members/C',m));assert.ok(!w('C','1234/members/C',{...m,name:'아홉글자가넘는이름임'}));assert.ok(!w('C','1234/members/C',{...m,x:1}));assert.ok(w('A','1234/members/A',null));assert.ok(!r('A','1234/members'));assert.ok(up('A','1234/members/A',{online:false}))});
test('행동: 참가한 사람이 자기 이름으로만, 고치기 불가',()=>{assert.ok(w('A','1234/actions/y',{uid:'A',body:'{}'}));assert.ok(!w('A','1234/actions/y',{uid:'B',body:'{}'}));assert.ok(!w('C','1234/actions/y',{uid:'C',body:'{}'}));assert.ok(!w('A','1234/actions/x',{uid:'A',body:'z'}));assert.ok(!r('A','1234/actions'));assert.ok(r('H','1234/actions'));assert.ok(!w('A','1234/actions/y',{uid:'A',body:'x'.repeat(2000)}))});
test('다른 곳은 막힘',()=>{assert.ok(!as('A').write('/other',1,{now}).allowed);assert.ok(!w('H','1234/zzz',1));assert.ok(!as('A').read('/').allowed)});
