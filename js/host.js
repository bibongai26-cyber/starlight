/* 별빛 원정대 - 큰 화면(방장): 방을 만들고, 규칙을 돌리고, 각자의 손패를 나눠 준다
 * 전체 state는 이 기기에만 있습니다. 새로고침해도 이어지도록 이 기기에 저장합니다. */
(function (root) {
  const CONFIG = root.SE_CONFIG;
  const E = root.SE_ENGINE;
  const S = root.SE_SYNC;
  const U = root.SE_UI;
  const { $, esc, store } = U;
  const SAVE_KEY = 'starlight/host/v3';

  let net = null;       // 열어 둔 방 (net.js)
  let room = null;      // 방 번호
  let test = false;     // 테스트 플레이: 손패 기기 한 대가 모든 자리를 맡는다. 규칙은 3~5인과 똑같다
  let count = 0;        // 인원
  let seats = [];       // 자리 → uid (빈자리는 null)
  let names = [];       // 자리 → 이름
  let members = {};     // uid → { name, online, at, want }
  let kicked = [];      // 방장이 내보낸 uid
  let offers = [];      // 보태겠다고 내놓은 동료 카드 [{ player, card }]
  let rev = 0;          // 보낼 때마다 1씩 커지는 번호. 손패 기기가 옛 화면을 보고 누른 행동을 걸러낸다
  let g = null;         // 진행 중인 판 { id, state, history, log, elapsed, last, lastPlay }

  const saved = () => { const s = store.get(SAVE_KEY); return s && Date.now() - s.time < 12 * 3600e3 && (!s.g || s.g.state.schema === E.SCHEMA) ? s : null; };
  const save = () => store.set(SAVE_KEY, { time: Date.now(), room, token: net.token, test, count, seats, names, kicked, rev, g: g && { ...g, history: g.history.slice(-20) } });

  // ---------- 방 열기 ----------
  async function create(n, asTest) {
    root.SE_MAIN.busy('방을 만드는 중');
    net = await root.SE_NET.openRoom(null, { members: onMembers, action: onAction });
    room = net.room; test = !!asTest;
    count = n; seats = Array(n).fill(null); names = seats.map(nameOf); members = {}; kicked = []; offers = []; rev = 0; g = null;
    U.keepAwake(); save(); refresh();
  }

  async function resume() {
    const s = saved();
    if (!s) return;
    root.SE_MAIN.busy('원정을 잇는 중');
    net = await root.SE_NET.openRoom(s, { members: onMembers, action: onAction });
    if (net.room !== s.room) root.SE_MAIN.notice(`방 번호가 ${net.room}번으로 바뀌었어요.`);
    ({ test, count, seats, names, kicked, rev, g } = s);
    room = net.room;
    if (g) g.last = Date.now();
    members = {}; offers = [];
    U.keepAwake(); save(); refresh();
  }

  // ---------- 자리 ----------
  const nameOf = (uid, i) => (!test && uid && members[uid] && members[uid].name) || `${i + 1}번`;
  const isOnline = (i) => !!(seats[i] && members[seats[i]] && members[seats[i]].online);

  function onMembers(next) {
    members = next;
    const waiting = Object.keys(members).filter((uid) => !seats.includes(uid) && !kicked.includes(uid)).sort((a, b) => members[a].at - members[b].at);
    if (!g && test) {
      const uid = seats[0] && members[seats[0]] ? seats[0] : waiting[0] || null;
      seats = seats.map(() => uid);
    } else if (!g) {
      // 대기실: 나간 사람 자리를 비우고, 들어온 순서대로 앉힌다
      seats = seats.map((uid) => (uid && members[uid] ? uid : null));
      for (const uid of waiting) { const i = seats.indexOf(null); if (i >= 0) seats[i] = uid; }
      names = seats.map(nameOf);
    } else {
      // 진행 중: 끊긴 사람의 자리를 다른 기기가 이어받을 수 있다
      for (const [uid, m] of Object.entries(members)) {
        if (!seats.includes(uid) && m.want >= 0 && m.want < count && !isOnline(m.want)) seats = seats.map((old, i) => (test || i === m.want ? uid : old));
      }
    }
    save(); refresh();
  }

  // ---------- 게임 ----------
  const count3 = U.countdown(() => refresh(), () => act({ type: 'strike' })); // 합체 공격: 하나, 둘, 셋!

  function startGame() {
    const state = E.createGame(CONFIG, { players: count, names });
    g = { id: Math.random().toString(36).slice(2, 10), state, history: [], log: [U.openingLine(state)], elapsed: 0, last: Date.now(), lastPlay: null };
    offers = [];
    U.closeDialog(); save(); refresh();
  }

  function onAction(uid, a) {
    const seat = seats[a.seat] === uid ? a.seat : -1;
    if (!g || seat < 0) return;
    if (a.type === 'again') { if (g.state.phase === 'over') startGame(); return; }
    if (a.type === 'offer') { offer(seat, a.card); return; }
    if (a.type === 'join') { act({ type: 'join', player: seat, card: a.card }); return; } // 여럿이 동시에 누르므로 번호는 보지 않는다
    if (a.type === 'strike' || a.type === 'caught') return; // 큰 화면만 할 수 있는 일
    // 옛 화면을 보고 누른 것이면 새 상태만 다시 보낸다 (그사이 동료가 카드를 보탰거나 거둔 경우 등)
    if (seat !== g.state.turn || a.rev !== rev) { refresh(); return; }
    const { rev: _, seat: __, ...action } = a;
    const skill = action.type === 'play' && (g.state.players[seat].hand.find((c) => c.id === (action.cards || [])[0]) || {}).kind === 'skill';
    if ((action.type === 'play' && !skill) || action.type === 'defend') action.assists = offers.map((o) => ({ player: o.player, card: o.card.id }));
    act(action);
  }

  function offer(seat, id) {
    const rest = offers.filter((o) => o.player !== seat);
    const mine = id && E.assistOptions(g.state).find((h) => h.player === seat && h.card.id === id);
    offers = mine ? [...rest, mine] : rest;
    refresh();
  }

  function act(action) {
    let result;
    try { result = E.apply(g.state, action); } catch { refresh(); return; }
    const now = Date.now();
    if (!U.quiet(action)) g.history.push({ state: g.state, log: g.log, elapsed: g.elapsed, lastPlay: g.lastPlay });
    if (action.type === 'cancel') g.history.pop(); // 준비하기 전과 똑같으므로
    if (g.history.length > 100) g.history.shift();
    if (now - g.last < 300000) g.elapsed += (now - g.last) / 1000;
    g.last = now;
    g.state = result.state;
    if (result.events.some((e) => e.type !== 'team')) g.log = [...g.log, U.logLine(g.state, action, result.events)];
    g.lastPlay = U.lastPlayOf(result.events, g.lastPlay);
    save(); refresh();
    const dmg = result.events.find((e) => e.type === 'damage');
    if (dmg) root.SE_STAGE.hit($('stage'), dmg.amount);
    if (g.state.phase === 'over') setTimeout(showResult, 900);
  }

  function undo() {
    const prev = g && g.history.pop();
    if (!prev) return;
    Object.assign(g, prev, { last: Date.now() });
    offers = [];
    U.closeDialog(); save(); refresh();
  }

  // ---------- 보내고 그리기 ----------
  function refresh() {
    rev++;
    count3.watch(!!g && E.teamReady(g.state));
    if (g) {
      // 상황이 바뀌어 더는 보탤 수 없게 된 카드는 내려놓는다
      const ok = E.assistOptions(g.state);
      offers = offers.filter((o) => ok.some((h) => h.player === o.player && h.card.id === o.card.id));
    }
    const pub = g
      ? S.publicView(g.state, { rev, test, game: g.id, count: count3.word(), offers, open: seats.map((_, i) => i).filter((i) => !isOnline(i)), elapsed: Math.round(g.elapsed) })
      : { rev, lobby: true, test, count, names, open: seats.map((_, i) => i).filter((i) => !seats[i]) };
    const hands = {};
    for (const uid of Object.keys(members)) {
      const mine = seats.map((_, i) => i).filter((i) => seats[i] === uid);
      hands[uid] = !mine.length ? null : g ? S.privateView(g.state, mine) : { seats: mine };
    }
    net.publish(pub, hands);
    draw();
  }

  const joinUrl = () => `${location.origin}${location.pathname}?room=${room}`;
  function qr(text) {
    const q = root.qrcode(0, 'M');
    q.addData(text); q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return `<svg class="qr" viewBox="-3 -3 ${n + 6} ${n + 6}" role="img" aria-label="참가 QR 코드"><rect x="-3" y="-3" width="${n + 6}" height="${n + 6}" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
  }

  function draw() {
    if (g) {
      root.SE_MAIN.game('stage');
      root.SE_STAGE.render($('stage'), {
        state: g.state, config: CONFIG, plan: null, last: g.lastPlay, canUndo: g.history.length > 0, big: true, count: count3.word(),
        offers, online: seats.map((_, i) => isOnline(i)), needHelp: S.needHelp(g.state),
      });
      return;
    }
    const full = seats.every(Boolean);
    root.SE_MAIN.screen(`
      <div class="lobby">
        <div class="lobby-join">${qr(joinUrl())}
          <div><p>${esc(location.host + location.pathname)}</p><strong>${room}</strong></div></div>
        <ul class="lobby-seats">${test
    ? `<li class="${full ? 'in' : ''}">${full ? '<b>손패 기기 연결됨</b>' : '손패 기기를 기다리는 중'}</li>`
    : seats.map((uid, i) => `<li class="${uid ? 'in' : ''}">${uid ? `<b>${esc(names[i])}</b><button type="button" data-kick="${i}" aria-label="${esc(names[i])} 내보내기">✕</button>` : '기다리는 중'}</li>`).join('')}</ul>
        ${test ? `<p>테스트 플레이 (${count}명 규칙)</p>` : ''}
        <button type="button" class="main" data-do="host-start" ${full ? '' : 'disabled'}>출발!</button>
        <button type="button" class="link" data-do="host-close">방 닫기</button>
      </div>`);
  }

  function showResult() {
    if (!g || g.state.phase !== 'over') return;
    U.openDialog(`${U.resultHtml(g.state, g.elapsed)}<button type="button" class="main" data-do="again">새 게임</button><button type="button" class="side" data-do="undo">되돌리기</button>`);
  }

  function close() {
    count3.stop();
    store.del(SAVE_KEY);
    net.close();
    net = null; g = null; room = null;
    root.SE_MAIN.home();
  }

  root.SE_HOST = {
    create, resume, saved,
    kick: (i) => { const uid = seats[i]; if (uid) { kicked.push(uid); seats[i] = null; } onMembers(members); },
    command: {
      'host-start': startGame,
      'host-close': close,
      undo,
      caught: () => act({ type: 'caught' }),
      again: startGame,
      menu: () => U.openDialog(`<h2>메뉴</h2><p class="room-code">방 번호 <b>${room}</b></p>
        <button type="button" class="side" data-do="rules">규칙</button>
        <button type="button" class="side" data-do="jobs">직업</button>
        <button type="button" class="side" data-do="log">기록</button>
        <button type="button" class="side" data-do="again">새 게임</button>
        <button type="button" class="side" data-do="host-close">방 닫기</button>${U.closeButton()}`),
      jobs: () => U.showJobs(g.state.players),
      log: () => U.showLog(g.log),
    },
    isOver: () => g && g.state.phase === 'over',
  };
})(globalThis);
