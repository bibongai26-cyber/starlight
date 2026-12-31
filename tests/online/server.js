// 시험용 서버: PeerJS 연결 서버(9000), 예비 통로로 쓸 MQTT 서버(8124)와 Nostr 서버(8125), 게임 화면(8123). 게임 실행에는 필요 없음
const http = require('http'); const fs = require('fs'); const path = require('path');
const { PeerServer } = require('peer');
const ROOT = path.join(__dirname, '../..');
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', mp3: 'audio/mpeg', woff2: 'font/woff2' };
const { Aedes } = require('aedes'); const { WebSocketServer, createWebSocketStream } = require('ws');
(Aedes.createBroker ? Aedes.createBroker() : Promise.resolve(new Aedes())).then((mqtt) => {
  new WebSocketServer({ port: 8124, host: '127.0.0.1', handleProtocols: () => 'mqtt' }).on('connection', (ws, q) => { const s = createWebSocketStream(ws); s.on('error', () => {}); mqtt.handle(s, q); });
  console.log('mqtt ready');
});
// Nostr 중계 서버 흉내(8125): 서명을 확인하고, 주제 꼬리표가 맞는 연결에 그대로 전한다. ODD=1 이면 스무 번에 한 번 말을 흘린다
require(path.join(ROOT, 'js/vendor/schnorr.min.js'));
const subs = new Map(); let nth = 0;
new WebSocketServer({ port: 8125, host: '127.0.0.1' }).on('connection', (ws) => {
  ws.on('close', () => subs.delete(ws));
  ws.on('message', async (raw) => {
    const m = JSON.parse(raw);
    if (m[0] === 'REQ') { subs.set(ws, { id: m[1], f: m[2] }); ws.send(JSON.stringify(['EOSE', m[1]])); return; }
    if (m[0] !== 'EVENT') return;
    const e = m[1]; const h = require('crypto').createHash('sha256').update(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])).digest('hex');
    const good = h === e.id && await globalThis.SE_SCHNORR.verify(Buffer.from(e.sig, 'hex'), Buffer.from(e.id, 'hex'), Buffer.from(e.pubkey, 'hex'));
    ws.send(JSON.stringify(['OK', e.id, good, good ? '' : 'invalid: bad signature']));
    if (!good || (process.env.ODD && ++nth % 20 === 0)) return;
    for (const [to, s] of subs) if (s.f.kinds.includes(e.kind) && e.tags.some(([k, v]) => k === 'x' && s.f['#x'].includes(v))) to.send(JSON.stringify(['EVENT', s.id, e]));
  });
});
PeerServer({ port: 9000, host: '127.0.0.1', path: '/' }, () => console.log('peer ready'));
http.createServer((q, r) => {
  let f = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/starlight/, '') || '/';
  if (f === '/') f = '/index.html';
  fs.readFile(path.join(ROOT, path.normalize(f)), (e, b) => {
    if (e) { r.statusCode = 404; r.end(); return; }
    r.setHeader('content-type', TYPE[f.split('.').pop()] || 'application/octet-stream'); r.end(b);
  });
}).listen(8123, '127.0.0.1', () => console.log('web ready'));
