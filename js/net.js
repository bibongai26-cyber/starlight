/* 별빛 원정대 - Firebase 연결 (Realtime Database + 익명 로그인)
 * 게임 규칙은 모르고, 글자를 보내고 받기만 합니다. 데이터 모양과 권한은 database.rules.json 을 보세요.
 *
 * rooms/{방 번호}/
 *   host, at, alive          방장 uid, 만든 시각, 큰 화면이 켜져 있는지
 *   public                   모두에게 보이는 정보 (JSON 글자)
 *   private/{uid}            그 사람에게만 보이는 손패 (JSON 글자)
 *   members/{uid}            { name, online, at, want? }  각자 자기 것만 씀
 *   actions/{id}             { uid, body }  손패 기기 → 큰 화면. 큰 화면이 읽고 지움
 */
(function (root) {
  const SDK = ['js/vendor/firebase-app-compat.js', 'js/vendor/firebase-auth-compat.js', 'js/vendor/firebase-database-compat.js'];
  const load = (src) => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => no(new Error('연결 파일을 불러오지 못했어요.'));
    document.head.append(s);
  });
  const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

  /** 사용자가 Firebase 설정을 고쳐야 하는 문제 */
  function setupError(message) { const e = new Error(message); e.code = 'setup'; return e; }
  // 주소가 틀리면 SDK 가 끝없이 기다리므로 시간을 정해 둔다
  const limit = (work) => Promise.race([work, new Promise((_, no) => { setTimeout(() => no(setupError('데이터베이스가 대답하지 않아요. 인터넷 연결과 databaseURL 을 확인해 주세요.')), 15000); })]);

  let ready = null; // 한 번만 연결
  function connect() {
    if (!ready) ready = start().catch((e) => { ready = null; throw e; });
    return ready;
  }

  async function start() {
    const setting = root.SE_FIREBASE || {};
    if (!setting.config) throw setupError('js/firebase-config.js에 Firebase 설정을 넣어야 해요.');
    if (!setting.config.databaseURL) throw setupError('firebaseConfig에 databaseURL이 없어요. Realtime Database를 먼저 만든 뒤 설정 값을 다시 복사해 주세요.');
    for (const src of SDK) await load(src); // 순서대로
    const fb = root.firebase;
    fb.initializeApp(setting.config);
    const db = fb.database();
    let uid;
    if (setting.emulator) { // 개발용: 로컬 시험 서버
      uid = localStorage.getItem('starlight/dev-uid') || `dev${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem('starlight/dev-uid', uid);
      db.useEmulator(setting.emulator.host, setting.emulator.port, { mockUserToken: { sub: uid } });
    } else {
      try { uid = (await fb.auth().signInAnonymously()).user.uid; } catch (e) {
        if (/network/.test(e.code)) throw new Error('인터넷에 연결하지 못했어요.');
        if (/api-key/.test(e.code)) throw setupError('apiKey가 맞지 않아요. 설정 값을 다시 복사해 주세요.');
        throw setupError(`익명 로그인이 꺼져 있어요. Authentication에서 익명을 켜 주세요. (${e.code})`);
      }
    }
    return api(db, uid, fb.database.ServerValue.TIMESTAMP);
  }

  function api(db, uid, NOW) {
    const room = (code, path) => db.ref(`rooms/${code}${path ? `/${path}` : ''}`);
    const watch = (ref, event, fn, onError) => { ref.on(event, fn, onError); return () => ref.off(event, fn); };
    const onConnection = (fn) => watch(db.ref('.info/connected'), 'value', (s) => fn(s.val() === true));
    // 연결될 때마다 "켜져 있음"을 적고, 끊기면 서버가 "꺼짐"으로 바꾼다
    const presence = (ref, on, off) => onConnection((yes) => { if (yes) ref.onDisconnect().update(off).then(() => ref.update(on)).catch(() => {}); });

    return {
      uid, onConnection,

      // ---------- 큰 화면 ----------
      /** 빈 방 번호를 찾아 만든다. 쓰고 있는 번호는 규칙이 막으므로 다른 번호로 다시 */
      async createRoom() {
        for (let i = 0; i < 20; i++) {
          const code = String(1000 + Math.floor(Math.random() * 9000));
          try { await limit(room(code).set({ host: uid, at: NOW, alive: true })); return code; } catch (e) { if (!/permission/i.test(String(e.code || e.message))) throw e; }
        }
        throw setupError('데이터베이스가 방 만들기를 막고 있어요. database.rules.json 내용을 규칙 탭에 게시했는지 확인해 주세요.');
      },
      async ownsRoom(code) { return (await limit(room(code, 'host').get())).val() === uid; },
      hostPresence: (code) => presence(room(code), { alive: true }, { alive: false }),
      /** hands: { uid: 객체 } */
      publish(code, pub, hands) {
        const up = { public: JSON.stringify(pub) };
        for (const [id, v] of Object.entries(hands || {})) up[`private/${id}`] = v ? JSON.stringify(v) : null;
        return room(code).update(up);
      },
      onMembers: (code, fn) => watch(room(code, 'members'), 'value', (s) => fn(s.val() || {})),
      onActions: (code, fn) => watch(room(code, 'actions'), 'child_added', (s) => { const v = s.val(); s.ref.remove(); const body = parse(v.body); if (body) fn(v.uid, body); }),
      closeRoom: (code) => { room(code).onDisconnect().cancel(); return room(code).remove(); },

      // ---------- 손패 기기 ----------
      async roomExists(code) { return (await limit(room(code, 'host').get())).exists(); },
      join(code, name, want) {
        const me = { name, online: true, at: NOW, ...(want === undefined ? {} : { want }) };
        return room(code, `members/${uid}`).set(me);
      },
      memberPresence: (code) => presence(room(code, `members/${uid}`), { online: true }, { online: false }),
      onPublic: (code, fn) => watch(room(code, 'public'), 'value', (s) => fn(s.exists() ? parse(s.val()) : null)),
      onPrivate: (code, fn) => watch(room(code, `private/${uid}`), 'value', (s) => fn(s.exists() ? parse(s.val()) : null)),
      onAlive: (code, fn) => watch(room(code, 'alive'), 'value', (s) => fn(s.val())),
      send: (code, body) => room(code, 'actions').push({ uid, body: JSON.stringify(body) }),
      leave: (code) => { room(code, `members/${uid}`).onDisconnect().cancel(); return room(code, `members/${uid}`).remove(); },
    };
  }

  root.SE_NET = { connect };
})(globalThis);
