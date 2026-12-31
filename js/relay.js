/* 별빛 원정대 - 예비 연결 (기기끼리 바로 이어지지 못할 때)
 * 공유기나 통신사가 기기끼리의 연결(net.js 의 PeerJS)을 막으면, 누구나 쓰는 공용 서버를 거쳐 주고받습니다.
 *   MQTT 서버(mqtt+주소)와 Nostr 중계 서버(nostr+주소). 여럿에 붙어 두고 먼저 대답한 두 곳으로 똑같이 보내, 하나가 끊겨도 이어집니다.
 *   Nostr 는 웹과 같은 443번만 써서, 다른 번호를 막는 학교나 회사의 인터넷에서도 됩니다. 저장되지 않는 종류의 글만 씁니다.
 * 두 기기가 모두 인터넷만 되면 이어집니다. 가입이나 설정이 없습니다.
 * 내용은 기기 두 대만 아는 열쇠(ECDH → AES-GCM)로 잠가 보내므로 서버는 읽을 수 없습니다.
 *   host(code, onConn) → { close }          큰 화면: 방 번호로 기다리기
 *   guest(code, onOpen, onClose) → { hello, close }   손패 기기: hello() 를 부르면 큰 화면을 찾기 시작
 * 주고받는 연결(conn)은 PeerJS 의 것과 같은 모양: open, send(글), close(), on('data' | 'close', 함수)
 */
(function (root) {
  const SERVERS = [ // 하나라도 되면 이어진다. 되는지는 check.html 에서 볼 수 있다
    'mqtt+wss://broker.emqx.io:8084/mqtt', 'mqtt+wss://broker.hivemq.com:8884/mqtt', 'mqtt+wss://mqtt.eclipseprojects.io:443/mqtt',
    'nostr+wss://relay.damus.io', 'nostr+wss://nos.lol', 'nostr+wss://relay.primal.net', 'nostr+wss://offchain.pub',
  ];
  const SCHNORR = 'js/vendor/schnorr.min.js';
  const WAYS = 2; // 한꺼번에 쓰는 서버 수
  const servers = () => root.SE_RELAY_SERVERS || SERVERS; // 시험할 때만 바꾼다
  const topic = (code, end) => `starlight-expedition/2/${code}/${end}`;
  const possible = () => !!(root.crypto && crypto.subtle && root.WebSocket);

  const enc = new TextEncoder(); const dec = new TextDecoder();
  const to64 = (buf) => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
  const from64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const rid = () => to64(crypto.getRandomValues(new Uint8Array(12))).replace(/\W/g, 'x');

  // ---------- MQTT 3.1.1 중 필요한 만큼만 (QoS 0) ----------
  const str = (text) => { const b = enc.encode(text); return [b.length >> 8, b.length & 255, ...b]; };
  function packet(head, body) {
    const size = []; let n = body.length;
    do { size.push((n % 128) + (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n);
    const out = new Uint8Array(1 + size.length + body.length);
    out[0] = head; out.set(size, 1); out.set(body, 1 + size.length);
    return out;
  }
  /** 서버 하나에 붙어 있기. 끊기면 다시 붙는다. onUp: 들을 준비가 됐을 때, onText(글, 이 서버) */
  const link = (address, ...on) => { const i = address.indexOf('+'); return (address.slice(0, i) === 'nostr' ? nostrLink : mqttLink)(address.slice(i + 1), ...on); };
  function mqttLink(url, listen, onText, onUp, onDown) {
    let ws = null; let up = false; let over = false; let buf = new Uint8Array(0); let again = 0; let wait = 2000;
    const send = (bytes) => { try { if (ws && ws.readyState === 1) ws.send(bytes); } catch { /* 막 끊긴 연결 */ } };
    const beat = setInterval(() => { if (up) send(packet(0xc0, [])); }, 30000);
    function open() {
      buf = new Uint8Array(0);
      let w;
      try { w = ws = new WebSocket(url, 'mqtt'); } catch { return; }
      w.binaryType = 'arraybuffer';
      w.onopen = () => send(packet(0x10, [...str('MQTT'), 4, 2, 0, 90, ...str(`se-${rid()}`)]));
      w.onmessage = (e) => { if (e.data instanceof ArrayBuffer) read(new Uint8Array(e.data)); };
      w.onclose = () => {
        if (ws !== w) return;
        const was = up; ws = null; up = false;
        if (over) return;
        if (was && onDown) onDown(me);
        again = setTimeout(open, wait); wait = Math.min(wait * 2, 30000);
      };
    }
    function read(more) {
      const all = new Uint8Array(buf.length + more.length); all.set(buf); all.set(more, buf.length); buf = all;
      for (;;) {
        let size = 0; let i = 1; let k = 1;
        for (;; i++) { if (i >= buf.length) return; size += (buf[i] & 127) * k; k *= 128; if (buf[i] < 128) break; if (i > 4) { ws.close(); return; } }
        const end = i + 1 + size;
        if (buf.length < end) return;
        const type = buf[0] >> 4; const body = buf.slice(i + 1, end); buf = buf.slice(end);
        if (type === 2) { if (body[1]) { ws.close(); return; } send(packet(0x82, [0, 1, ...str(listen), 0])); }
        else if (type === 9) { up = true; wait = 2000; if (onUp) onUp(me); }
        else if (type === 3) onText(dec.decode(body.slice(2 + body[0] * 256 + body[1])), me);
      }
    }
    const me = {
      up: () => up,
      send(where, text) { const t = str(where); const b = enc.encode(text); const all = new Uint8Array(t.length + b.length); all.set(t); all.set(b, t.length); if (up) send(packet(0x30, all)); },
      close() { over = true; up = false; clearInterval(beat); clearTimeout(again); const w = ws; ws = null; if (w) { try { w.send(packet(0xe0, [])); w.close(); } catch { /* 이미 끊김 */ } } },
    };
    open();
    return me;
  }

  // ---------- Nostr: 저장되지 않는 글(kind 20000~29999)을 주제 꼬리표로 주고받는다 ----------
  const KIND = 22187;
  const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  let signer = null;
  function getSigner() { // 서명 도구는 처음 쓸 때만 내려받는다. 이름은 켤 때마다 새로 만든다
    if (!signer) {
      signer = new Promise((ok, no) => {
        if (root.SE_SCHNORR) { ok(); return; }
        const s = document.createElement('script'); s.src = SCHNORR; s.onload = ok; s.onerror = () => { signer = null; no(new Error('서명 도구를 불러오지 못함')); };
        document.head.append(s);
      }).then(() => { const key = crypto.getRandomValues(new Uint8Array(32)); return { key, who: hex(root.SE_SCHNORR.open(key)) }; });
    }
    return signer;
  }
  function nostrLink(url, listen, onText, onUp, onDown) {
    let ws = null; let up = false; let over = false; let again = 0; let wait = 2000; let turn = Promise.resolve();
    function open() {
      let w;
      try { w = ws = new WebSocket(url); } catch { return; }
      const ready = () => { if (ws === w && !up) { up = true; wait = 2000; if (onUp) onUp(me); } };
      w.onopen = () => { w.send(JSON.stringify(['REQ', 'se', { kinds: [KIND], '#x': [listen], since: Math.floor(Date.now() / 1000) - 60 }])); };
      w.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (!Array.isArray(m)) return;
        if (m[0] === 'EOSE') ready();
        else if (m[0] === 'EVENT' && m[2] && typeof m[2].content === 'string') { ready(); onText(m[2].content, me); }
        else if (m[0] === 'CLOSED') w.close();
        else if (m[0] === 'OK' && m[2] === false) me.refused = String(m[3]);
      };
      w.onclose = () => {
        if (ws !== w) return;
        const was = up; ws = null; up = false;
        if (over) return;
        if (was && onDown) onDown(me);
        again = setTimeout(open, wait); wait = Math.min(wait * 2, 30000);
      };
    }
    const me = {
      up: () => up,
      send(where, text) {
        turn = turn.then(async () => {
          const { key, who } = await getSigner();
          const e = { pubkey: who, created_at: Math.floor(Date.now() / 1000), kind: KIND, tags: [['x', where]], content: text };
          const id = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]))));
          const sig = hex(await root.SE_SCHNORR.sign(id, key));
          if (ws && ws.readyState === 1) ws.send(JSON.stringify(['EVENT', { ...e, id: hex(id), sig }]));
        }).catch(() => {});
      },
      close() { over = true; up = false; clearTimeout(again); const w = ws; ws = null; if (w) turn.then(() => { try { w.close(); } catch { /* 이미 끊김 */ } }); },
    };
    open();
    return me;
  }

  // ---------- 잠그기 ----------
  const makeKeys = async () => { const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']); return { mine: pair.privateKey, open: to64(await crypto.subtle.exportKey('raw', pair.publicKey)) }; };
  const share = async (mine, theirs) => crypto.subtle.deriveKey({ name: 'ECDH', public: await crypto.subtle.importKey('raw', from64(theirs), { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, mine, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const parse = (text) => { try { const m = JSON.parse(text); return m && typeof m === 'object' ? m : null; } catch { return null; } };

  /** 잠근 말을 순서대로, 빠짐없이 주고받는 연결. put(묶음) 은 지금 쓰는 서버들로 내보낸다.
   *  말마다 번호(n)를 붙여 같은 말은 한 번만 전하고, 어디까지 받았는지(a)를 함께 알린다. 대답이 없는 말은 다시 보낸다 */
  function makeConn(key, put, onEnd) {
    const on = { data: [], close: [] };
    const emit = (type, x) => on[type].forEach((f) => f(x));
    let out = Promise.resolve(); let count = 0; let next = 1; let owe = 0;
    const early = new Map(); // 먼저 온 뒤 번호의 말
    let sent = [];           // 아직 받았다는 대답이 없는 말
    const post = (n, text) => {
      clearTimeout(owe); owe = 0;
      out = out.then(async () => {
        const v = crypto.getRandomValues(new Uint8Array(12));
        put({ v: to64(v), d: to64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: v }, key, enc.encode(`${n} ${next - 1} ${text}`))) });
      }).catch(() => {});
    };
    const again = setInterval(() => {
      const now = Date.now();
      sent = sent.filter((x) => x.tries < 8);
      for (const x of sent) if (now - x.at > 2500) { x.at = now; x.tries++; post(x.n, x.text); }
    }, 1000);
    const conn = {
      open: true, slow: true, // slow: 공용 서버이니 살아 있다는 신호를 드물게 (net.js)
      on(type, f) { if (on[type]) on[type].push(f); },
      send(text) { const x = { n: ++count, text, at: Date.now(), tries: 0 }; sent.push(x); post(x.n, text); },
      async take(m) {
        let text;
        try { text = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: from64(m.v) }, key, from64(m.d))); } catch { return; } // 우리 것이 아님
        const [, n, a, body] = /^(\d+) (\d+) ([^]*)$/.exec(text) || [];
        if (n === undefined || !conn.open) return;
        sent = sent.filter((x) => x.n > Number(a));
        if (n === '0') return; // 받았다는 대답뿐
        if (!owe) owe = setTimeout(() => { if (conn.open) post(0, ''); }, 400); // 그 사이 보낼 말이 있으면 거기에 실린다
        if (Number(n) >= next) early.set(Number(n), body);
        while (early.has(next)) { const t = early.get(next); early.delete(next); next++; if (conn.open) emit('data', t); }
      },
      end() { if (!conn.open) return; conn.open = false; clearInterval(again); clearTimeout(owe); if (onEnd) onEnd(); emit('close'); },
      close() { out.then(() => conn.end()); },
    };
    return conn;
  }

  // ---------- 큰 화면 ----------
  function host(code, onConn) {
    if (!possible()) return { close() {} };
    const keys = makeKeys();
    const conns = new Map(); // 손패 기기의 번호 → { k, conn, ways(그 기기가 쓰는 서버들) }
    let turn = Promise.resolve();
    async function hear(text, l) {
      const m = parse(text);
      if (!m || typeof m.c !== 'string' || !/^\w{8,24}$/.test(m.c)) return;
      const reply = (x) => l.send(topic(code, m.c), JSON.stringify(x));
      let one = conns.get(m.c);
      if (m.k) { // 인사: 서로의 열쇠를 나눈다. 같은 인사가 여러 서버로 와도 연결은 하나
        const { mine, open } = await keys;
        if (!one || one.k !== m.k) {
          if (conns.size > 40) conns.values().next().value.conn.end(); // 가장 오래 조용한 것부터 잊는다
          one = { k: m.k, ways: new Set() };
          const it = one;
          one.conn = makeConn(await share(mine, m.k), (x) => { const t = JSON.stringify(x); it.ways.forEach((w) => w.send(topic(code, m.c), t)); }, () => conns.delete(m.c));
          conns.set(m.c, one);
          onConn(one.conn);
        }
        reply({ k: open });
      } else if (!one) reply({ x: 1 }); // 큰 화면이 새로고침되어 모르는 연결: 다시 인사하라고 알린다
      else if (m.d) { one.ways.add(l); conns.delete(m.c); conns.set(m.c, one); await one.conn.take(m); } // 최근에 쓴 것을 뒤로
    }
    const links = servers().map((url) => link(url, topic(code, 'host'), (text, l) => { turn = turn.then(() => hear(text, l)).catch(() => {}); }));
    return { close() { links.forEach((l) => l.close()); } };
  }

  // ---------- 손패 기기 ----------
  function guest(code, onOpen) {
    if (!possible()) return { hello() {}, close() {} };
    const id = rid(); const keys = makeKeys(); const ways = new Set();
    let conn = null; let calling = false; let over = false; let turn = Promise.resolve();
    const call = async (l) => { const { open } = await keys; if (calling && ways.size < WAYS && !ways.has(l) && !over) l.send(topic(code, 'host'), JSON.stringify({ c: id, k: open })); };
    async function hear(text, l) {
      const m = parse(text);
      if (!m || over) return;
      if (m.k) { // 먼저 대답한 서버들만 쓴다
        if (ways.size >= WAYS) return;
        if (conn) { ways.add(l); return; }
        const key = await share((await keys).mine, m.k);
        if (over) return;
        ways.add(l); conn = makeConn(key, (x) => { const t = JSON.stringify({ c: id, ...x }); ways.forEach((w) => w.send(topic(code, 'host'), t)); });
        onOpen(conn);
      } else if (m.x && conn) conn.end();
      else if (m.d && conn) await conn.take(m);
    }
    const links = servers().map((url) => link(url, topic(code, id), (text, l) => { turn = turn.then(() => hear(text, l)).catch(() => {}); }, call, (l) => { if (ways.delete(l) && !ways.size && conn) conn.end(); }));
    let left = 12;
    const timer = setInterval(() => { if (calling && (ways.size < WAYS) && left-- > 0) links.forEach((l) => { if (l.up()) call(l); }); }, 1500);
    // 쓰지 않는 서버는 놓아준다
    const tidy = setTimeout(() => { if (conn) links.forEach((l) => { if (!ways.has(l)) l.close(); }); }, 20000);
    return {
      hello() { if (!calling) { calling = true; links.forEach((l) => { if (l.up()) call(l); }); } },
      close() { over = true; clearInterval(timer); clearTimeout(tidy); links.forEach((l) => l.close()); },
    };
  }

  /** 점검용(check.html): 서버 하나에 붙어 count 번 보내고 되돌아온 수를 센다 */
  function probe(url, count, done) {
    const t0 = Date.now(); const where = `starlight-expedition/check/${rid()}`; let back = 0; let opened = 0; let first = 0; const got = new Set();
    const l = link(url, where, (text) => { got.add(text); back = got.size; if (!first) first = Date.now() - t0; if (back === count) end(); }, () => { if (opened) return; opened = Date.now() - t0; for (let i = 0; i < count; i++) setTimeout(() => l.send(where, `${i}`.padEnd(2000, '.')), i * 150); });
    const timer = setTimeout(() => end(), 16000);
    function end() { clearTimeout(timer); l.close(); done({ opened, first, back, refused: l.refused }); }
  }

  root.SE_RELAY = { host, guest, probe, SERVERS };
})(globalThis);
