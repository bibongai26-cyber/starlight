// 시험용 서버: PeerJS 연결 서버(9000), 예비 통로로 쓸 MQTT 서버(8124), 게임 화면(8123). 게임 실행에는 필요 없음
const http = require('http'); const fs = require('fs'); const path = require('path');
const { PeerServer } = require('peer');
const ROOT = path.join(__dirname, '../..');
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', mp3: 'audio/mpeg', woff2: 'font/woff2' };
const { Aedes } = require('aedes'); const { WebSocketServer, createWebSocketStream } = require('ws');
(Aedes.createBroker ? Aedes.createBroker() : Promise.resolve(new Aedes())).then((mqtt) => {
  new WebSocketServer({ port: 8124, host: '127.0.0.1', handleProtocols: () => 'mqtt' }).on('connection', (ws, q) => { const s = createWebSocketStream(ws); s.on('error', () => {}); mqtt.handle(s, q); });
  console.log('mqtt ready');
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
