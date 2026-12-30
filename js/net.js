/* 별빛 원정대 - 기기 연결 (PeerJS: 기기끼리 직접 연결)
 * 가입이나 설정이 없습니다. 큰 화면이 방 번호로 자기를 알리면, 손패 기기가 그 번호로 바로 연결합니다.
 * PeerJS 공용 서버는 서로를 찾아 줄 때만 쓰고, 게임 내용은 기기끼리 주고받습니다.
 * 게임 규칙은 모릅니다. 주고받는 말(t):
 *   손패 → 큰 화면  join { uid, name, want? }   act { body }   away(창이 닫힘)   bye(스스로 나감)   ping
 *   큰 화면 → 손패  view { pub, priv }          closed   replaced   ping
 * uid 는 기기마다 하나인 비밀 번호. 다시 연결해도 같은 자리에 앉게 해 준다.
 */
(function (root) {
  const SDK = 'js/vendor/peerjs.min.js';
  const PREFIX = 'starlight-expedition-';
  const PING = 2000;     // 살아 있다는 신호 간격
  const SILENT = 6000;   // 이만큼 조용하면 끊긴 것으로 본다
  const UID_KEY = 'starlight/uid';

  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  const parse = (text) => { try { const m = JSON.parse(text); return m && typeof m === 'object' ? m : null; } catch { return null; } };
  const tell = (conn, m) => { try { if (conn && conn.open) { conn.send(JSON.stringify(m)); return true; } } catch { /* 막 끊긴 연결 */ } return false; };
  const options = () => ({ debug: 0, ...root.SE_PEER }); // SE_PEER: 시험할 때만 쓰는 서버 주소
  const kill = (peer) => { try { peer.destroy(); } catch { /* 이미 끝난 연결 */ } };

  let loading = null;
  function load() {
    if (root.Peer) return Promise.resolve();
    if (!loading) {
      loading = new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = SDK; s.onload = ok;
        s.onerror = () => { loading = null; s.remove(); no(new Error('연결 파일을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.')); };
        document.head.append(s);
      });
    }
    return loading;
  }

  function myUid() {
    let uid = null;
    try { uid = localStorage.getItem(UID_KEY); } catch { /* 저장 불가 환경 */ }
    if (!uid) { uid = rid(); try { localStorage.setItem(UID_KEY, uid); } catch { /* 저장 불가 환경 */ } }
    return uid;
  }

  function problem(type, code) {
    const text = {
      'peer-unavailable': `${code}번 방이 없어요. 큰 화면의 번호를 확인해 주세요.`,
      timeout: '큰 화면에 연결하지 못했어요. 같은 와이파이인지 확인해 주세요.',
      lost: '큰 화면에 연결하지 못했어요. 같은 와이파이인지 확인해 주세요.',
      'browser-incompatible': '이 브라우저로는 연결할 수 없어요. 크롬이나 삼성 인터넷으로 열어 주세요.',
    }[type] || '연결 서버에 닿지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.';
    return Object.assign(new Error(text), { type });
  }

  // ---------- 큰 화면 ----------
  /** 이름(id)을 걸고 기다리기 시작한다. 같은 token 이면 새로고침한 뒤에도 같은 이름을 바로 되찾는다 */
  function register(code, token) {
    return new Promise((ok, no) => {
      const peer = new root.Peer(PREFIX + code, { ...options(), token });
      let done = false;
      const fail = (type) => { if (done) return; done = true; clearTimeout(timer); kill(peer); no(problem(type, code)); };
      const timer = setTimeout(() => fail('server'), 12000);
      peer.on('open', () => { if (done) return; done = true; clearTimeout(timer); ok(peer); });
      peer.on('error', (e) => fail(e.type));
    });
  }

  /** before: 이어 할 때 { room, token }. on: { members(목록), action(uid, body) } */
  async function openRoom(before, on) {
    await load();
    const token = (before && before.token) || rid();
    let code = before && before.room;
    let peer = null;
    for (let i = 0; !peer; i++) {
      if (!code || i > 2) code = String(1000 + Math.floor(Math.random() * 9000)); // 번호를 남이 쓰고 있으면 다른 번호로
      try { peer = await register(code, token); } catch (e) {
        if (e.type !== 'unavailable-id' || i > 12) throw e;
        if (!before) code = null;
      }
    }

    const members = new Map(); // uid → { name, want, at, online, seen, conn }
    let closed = false;
    const changed = () => { if (!closed) on.members(Object.fromEntries([...members].map(([uid, m]) => [uid, { name: m.name, want: m.want, at: m.at, online: m.online }]))); };

    function listen(p) {
      p.on('connection', (conn) => {
        let uid = null;
        const me = () => { const m = members.get(uid); return m && m.conn === conn ? m : null; };
        conn.on('data', (raw) => {
          const m = parse(raw);
          if (!m || closed) return;
          if (m.t === 'join') {
            if (!/^[0-9a-f]{32}$/.test(m.uid)) return;
            uid = m.uid;
            const old = members.get(uid);
            if (old && old.conn !== conn) { const c = old.conn; tell(c, { t: 'replaced' }); setTimeout(() => { try { c.close(); } catch { /* 이미 끊김 */ } }, 500); }
            members.set(uid, { name: String(m.name || '').trim().slice(0, 6), want: Number.isInteger(m.want) ? m.want : undefined, at: old ? old.at : Date.now(), online: true, seen: Date.now(), conn });
            changed();
            return;
          }
          const mine = me();
          if (!mine) return;
          if (m.t === 'away') { gone(); return; }
          mine.seen = Date.now();
          if (!mine.online) { mine.online = true; changed(); }
          if (m.t === 'act' && m.body && typeof m.body === 'object') on.action(uid, m.body);
          else if (m.t === 'bye') { members.delete(uid); changed(); } else if (m.t === 'ping') tell(conn, { t: 'ping' });
        });
        const gone = () => { const mine = me(); if (mine && mine.online) { mine.online = false; changed(); } };
        conn.on('close', gone); conn.on('error', gone);
      });
      p.on('error', () => {}); // 방을 연 뒤의 서버 오류는 아래 tick 이 다시 잇는다. 이미 이어진 기기와는 끊기지 않는다
    }
    listen(peer);

    let last = Date.now(); let reopening = false;
    const tick = setInterval(() => {
      const now = Date.now();
      const slept = now - last > PING * 3; // 노트북이 잠들었다 깬 경우: 기기들이 신호를 보낼 시간을 준다
      last = now;
      let lost = false;
      for (const m of members.values()) {
        if (slept) m.seen = now;
        if (m.online && now - m.seen > SILENT) { m.online = false; lost = true; }
        tell(m.conn, { t: 'ping' });
      }
      if (lost) changed();
      if (peer.destroyed) {
        if (reopening) return;
        reopening = true;
        register(code, token).then((p) => { if (closed) kill(p); else { peer = p; listen(p); } }).catch(() => {}).finally(() => { reopening = false; });
      } else if (peer.disconnected) { try { peer.reconnect(); } catch { /* 다음 차례에 다시 */ } }
    }, PING);

    return {
      room: code, token,
      /** hands: { uid: 그 사람에게만 보일 것 } */
      publish(pub, hands) { for (const [uid, m] of members) if (m.online) tell(m.conn, { t: 'view', pub, priv: hands[uid] || null }); },
      close() {
        closed = true; clearInterval(tick);
        for (const m of members.values()) tell(m.conn, { t: 'closed' });
        setTimeout(() => kill(peer), 500); // 마지막 말이 전해질 시간
      },
    };
  }

  // ---------- 손패 기기 ----------
  /** on: { view(pub, priv), link(연결됨), end('closed' | 'replaced') }
   *  patient: 하던 방으로 돌아갈 때. 큰 화면이 아직 없어도 포기하지 않고 기다린다 */
  async function joinRoom(code, name, on, patient) {
    await load();
    const me = { uid: myUid(), name };
    let peer = null; let conn = null;
    let live = false;    // 큰 화면과 이어져 있는지
    let seen = 0;        // 마지막으로 소식을 들은 때
    let fail = () => {}; // 지금 시도를 접고 다시 잇기
    let retry = 0; let over = false; let joined = false;
    let ok; let no;
    const first = new Promise((a, b) => { ok = a; no = b; });

    const away = () => tell(conn, { t: 'away' }); // 창을 닫거나 새로고침하면 큰 화면이 바로 알게
    addEventListener('pagehide', away);
    function stop() { over = true; live = false; removeEventListener('pagehide', away); clearTimeout(retry); clearInterval(tick); const p = peer; if (p) setTimeout(() => kill(p), 500); }

    function attempt() {
      if (over) return;
      if (peer) kill(peer);
      live = false; conn = null;
      const p = peer = new root.Peer(rid(), options());
      let dead = false;
      const giveUp = fail = (type) => {
        if (dead || over || peer !== p) return;
        dead = true; live = false; clearTimeout(timer);
        if (!joined && !patient) { stop(); no(problem(type, code)); return; }
        on.link(false);
        retry = setTimeout(attempt, 1500);
      };
      const timer = setTimeout(() => giveUp('timeout'), 12000);
      p.on('error', (e) => { if (!live) giveUp(e.type); }); // 이어진 뒤의 서버 오류는 상관없음
      p.on('open', () => {
        if (dead || over || conn) return;
        const c = conn = p.connect(PREFIX + code, { reliable: true });
        c.on('open', () => tell(c, { t: 'join', ...me }));
        c.on('close', () => giveUp('lost'));
        c.on('error', () => giveUp('lost'));
        c.on('data', (raw) => {
          const m = parse(raw);
          if (!m || dead || over) return;
          seen = Date.now();
          if (m.t === 'view') {
            clearTimeout(timer);
            if (!live) { live = true; on.link(true); }
            if (!joined) { joined = true; ok(); }
            on.view(m.pub, m.priv);
          } else if (m.t === 'closed' || m.t === 'replaced') { stop(); on.end(m.t); }
        });
      });
    }

    let last = Date.now(); let pinged = 0;
    const tick = setInterval(() => {
      const now = Date.now();
      if (now - last > 3000) seen = Math.max(seen, now - SILENT + 3000); // 화면이 꺼졌다 켜짐: 3초 안에 대답이 없으면 다시 잇는다
      last = now;
      if (!live) return;
      if (now - pinged >= PING) { pinged = now; tell(conn, { t: 'ping' }); }
      if (now - seen > SILENT) fail('lost');
    }, 1000);

    attempt();
    if (patient) ok();
    await first;
    return {
      send: (body) => live && tell(conn, { t: 'act', body }),
      /** 끊긴 사람의 자리를 이어받기 */
      claim(seat) { me.want = seat; tell(conn, { t: 'join', ...me }); },
      leave() { tell(conn, { t: 'bye' }); stop(); },
    };
  }

  root.SE_NET = { openRoom, joinRoom };
})(globalThis);
