/* 별빛 원정대 - 큰 화면(방장): 방을 만들고, 규칙을 돌리고, 각자의 손패를 나눠 준다
 * 전체 state는 이 기기에만 있습니다. 새로고침해도 이어지도록 이 기기에 저장합니다. */
(function (root) {
  const CONFIG = root.SE_CONFIG;
  const E = root.SE_ENGINE;
  const S = root.SE_SYNC;
  const U = root.SE_UI;
  const { $, esc, store } = U;
  const SAVE_KEY = 'starlight/host/v4';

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
  let paused = false;   // 누군가 나가서 멈춘 상태
  let short = false;    // 방금 막기가 모자랐음
  let showing = null;   // 연출 중: { before 행동하기 전의 state, gone 손을 떠난 카드 id }. 끝나면 새 상황을 모두에게 보낸다
  let show = null;      // 연출 (show.js)
  let caughtLater = false; // 연출 중에 "들켰다!"를 누름
  let seated = 0;       // 대기실에 앉은 사람 수 (소리를 내려고)
  let g = null;         // 진행 중인 판 { id, state, history, log, elapsed, last, lastPlay }

  const saved = () => { const s = store.get(SAVE_KEY); return s && Date.now() - s.time < 12 * 3600e3 && (!s.g || s.g.state.schema === E.SCHEMA) ? s : null; };
  const save = () => store.set(SAVE_KEY, { time: Date.now(), room, token: net.token, test, count, seats, names, kicked, rev, g: g && { ...g, history: g.history.slice(-20) } });

  const sfx = (name, opt) => root.SE_SOUND.play(name, opt);

  // ---------- 방 열기 ----------
  async function create(n, asTest) {
    root.SE_SOUND.full();
    root.SE_MAIN.busy('방을 만드는 중');
    net = await root.SE_NET.openRoom(null, { members: onMembers, action: onAction });
    room = net.room; test = !!asTest;
    count = n; seats = Array(n).fill(null); names = seats.map(nameOf); members = {}; kicked = []; offers = []; rev = 0; g = null; seated = 0; endShow();
    U.keepAwake(); save(); refresh();
  }

  async function resume() {
    const s = saved();
    if (!s) return;
    root.SE_SOUND.full();
    root.SE_MAIN.busy('원정을 잇는 중');
    net = await root.SE_NET.openRoom(s, { members: onMembers, action: onAction });
    if (net.room !== s.room) root.SE_MAIN.notice(`방 번호가 ${net.room}번으로 바뀌었어요.`);
    ({ test, count, seats, names, kicked, rev, g } = s);
    room = net.room;
    if (g) g.last = Date.now();
    members = {}; offers = []; endShow();
    U.keepAwake(); save(); refresh();
  }

  // ---------- 자리 ----------
  const nameOf = (uid, i) => (!test && uid && members[uid] && members[uid].name) || `${i + 1}번`;
  /** 진행 중인데 연결이 없는 자리. 하나라도 있으면 게임이 멈춘다 */
  const away = () => (g && g.state.phase !== 'over' ? seats.map((_, i) => i).filter((i) => !isOnline(i)) : []);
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
      const n = new Set(seats.filter(Boolean)).size;
      if (n !== seated) sfx(n > seated ? 'join' : 'gone');
      seated = n;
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
    offers = []; short = false; paused = false;
    endShow();
    U.closeDialog(); save(); refresh();
    show.intro(state);
  }

  function onAction(uid, a) {
    const seat = seats[a.seat] === uid ? a.seat : -1;
    if (!g || seat < 0 || showing) return; // 연출 중에는 받지 않는다
    if (a.type === 'again') { if (g.state.phase === 'over') startGame(); return; }
    if (away().length) { refresh(); return; } // 멈춘 동안에는 아무것도 할 수 없다
    if (a.type === 'offer') { offer(seat, a.card); return; }
    if (a.type === 'join') { act({ type: 'join', player: seat, card: a.card }); return; } // 여럿이 동시에 누르므로 번호는 보지 않는다
    if (a.type === 'strike' || a.type === 'caught') return; // 큰 화면만 할 수 있는 일
    // 옛 화면을 보고 누른 것이면 새 상태만 다시 보낸다 (그사이 동료가 카드를 보탰거나 거둔 경우 등)
    if (seat !== g.state.turn || a.rev !== rev) { refresh(); return; }
    const { rev: _, seat: __, ...action } = a;
    U.addAssists(g.state, action, offers);
    // 동료 카드의 숫자는 비밀이라, 모자란지는 막아 봐야 안다
    if (action.type === 'defend' && !U.canBlock(g.state, action)) { short = true; sfx('nope'); refresh(); return; }
    act(action);
  }

  function offer(seat, id) {
    const rest = offers.filter((o) => o.player !== seat);
    const mine = id && E.assistOptions(g.state).find((h) => h.player === seat && h.card.id === id);
    offers = mine ? [...rest, mine] : rest;
    if (mine) sfx('offer');
    short = false;
    refresh();
  }

  function act(action) {
    if (showing) { caughtLater = caughtLater || action.type === 'caught'; return; }
    const before = g.state;
    let result;
    try { result = E.apply(g.state, action); } catch { refresh(); return; }
    const now = Date.now();
    if (!U.quiet(action)) g.history.push({ state: g.state, log: g.log, elapsed: g.elapsed, lastPlay: g.lastPlay });
    if (action.type === 'cancel') g.history.pop(); // 준비하기 전과 똑같으므로
    if (g.history.length > 100) g.history.shift();
    if (now - g.last < 300000) g.elapsed += (now - g.last) / 1000;
    g.last = now;
    g.state = result.state;
    short = false;
    if (result.events.some((e) => e.type !== 'team')) g.log = [...g.log, U.logLine(g.state, action, result.events)];
    g.lastPlay = U.lastPlayOf(result.events, g.lastPlay);
    save();
    if (action.type === 'join' && action.card) sfx('ready');
    if (!result.events.length || action.type === 'team') { refresh(); if (show && action.type === 'team') show.run({ before, after: g.state, events: result.events, redraw: draw, done: () => {} }); return; }
    // 큰 화면에서 장면을 보여 주는 동안 손패 기기는 기다리고, 끝나면 새 상황을 받는다
    showing = { before, gone: S.goneCards(result.events) };
    refresh();
    show.run({ before, after: g.state, events: result.events, redraw: draw, done: () => {
      showing = null; refresh(); showResult();
      if (caughtLater) { caughtLater = false; if (E.canCatch(g.state)) act({ type: 'caught' }); }
    } });
  }
  /** 연출을 그 자리에서 끝낸다 (누가 나갔거나, 되돌리거나, 새로 시작할 때) */
  function endShow() {
    if (!show) show = root.SE_SHOW.create($('stage'));
    show.stop(); showing = null; caughtLater = false;
  }

  function undo() {
    const prev = g && g.history.pop();
    if (!prev) return;
    endShow();
    Object.assign(g, prev, { last: Date.now() });
    offers = []; short = false;
    U.closeDialog(); save(); refresh();
  }

  // ---------- 보내고 그리기 ----------
  function refresh() {
    rev++;
    const gone = away();
    if (g && gone.length > 0 !== paused) { // 멈춘 시간은 플레이 시간에서 뺀다
      paused = !paused;
      sfx(paused ? 'gone' : 'join');
      if (paused) endShow();
      const time = Date.now();
      if (paused && time - g.last < 300000) g.elapsed += (time - g.last) / 1000;
      g.last = time;
    }
    count3.watch(!!g && !paused && E.teamReady(g.state));
    if (g) {
      // 상황이 바뀌어 더는 보탤 수 없게 된 카드는 내려놓는다
      const ok = E.assistOptions(g.state);
      offers = offers.filter((o) => ok.some((h) => h.player === o.player && h.card.id === o.card.id));
    }
    const now = showing ? showing.before : g && g.state; // 연출이 끝나기 전에는 결과를 미리 알리지 않는다
    const pub = g
      ? S.publicView(now, { rev, test, game: g.id, count: count3.word(), show: !!showing, offers: showing ? [] : offers, short, paused: waitingFor(gone), open: seats.map((_, i) => i).filter((i) => !isOnline(i)), elapsed: Math.round(g.elapsed) })
      : { rev, lobby: true, test, count, names, open: seats.map((_, i) => i).filter((i) => !seats[i]) };
    const hands = {};
    for (const uid of Object.keys(members)) {
      const mine = seats.map((_, i) => i).filter((i) => seats[i] === uid);
      hands[uid] = !mine.length ? null : g ? S.privateView(now, mine, showing ? [] : offers, showing && showing.gone) : { seats: mine };
    }
    net.publish(pub, hands);
    if (!showing) draw();
  }
  // 멈췄을 때 기다리는 사람 이름
  const waitingFor = (gone) => (test && gone.length ? ['손패 기기'] : gone.map((i) => names[i]));

  const joinUrl = () => `${location.origin}${location.pathname}?room=${room}`;
  function qr(text) {
    const q = root.qrcode(0, 'M');
    q.addData(text); q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return `<svg class="qr" viewBox="-3 -3 ${n + 6} ${n + 6}" role="img" aria-label="참가 QR 코드"><rect x="-3" y="-3" width="${n + 6}" height="${n + 6}" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
  }

  // 누가 나가면: 돌아오는 방법을 큰 화면에 보여 준다
  const pauseHtml = () => `<div class="pause" role="alert"><div>
      <h2>잠깐 멈춤</h2><p><b>${waitingFor(away()).map(esc).join(', ')}</b> 기다리는 중</p>
      <div class="lobby-join">${qr(joinUrl())}<div><p>QR을 찍거나<br>방 번호로 돌아오기</p><strong>${room}</strong></div></div></div></div>`;

  function draw() {
    if (g) {
      root.SE_MAIN.game('stage');
      root.SE_STAGE.render($('stage'), {
        state: g.state, config: CONFIG, plan: null, last: g.lastPlay, canUndo: g.history.length > 0 && !paused, big: true, count: count3.word(), short,
        pause: paused ? pauseHtml() : '',
        offers: S.hideOffers(offers), online: seats.map((_, i) => isOnline(i)), needHelp: S.needHelp(g.state),
      });
      show.settle(g.state, paused);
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
    U.openDialog(`${U.resultHtml(g.state, g.elapsed)}<button type="button" class="main" data-do="again">새 게임</button><button type="button" class="side" data-do="undo">되돌리기</button>`, g.state.result);
  }

  function close() {
    count3.stop(); endShow();
    store.del(SAVE_KEY);
    net.close();
    net = null; g = null; room = null;
    root.SE_MAIN.home();
  }
  const askClose = () => (g || Object.keys(members).length ? U.ask('방을 닫을까요?', '모두 게임에서 나가고, 하던 판은 사라져요.', 'close-now', '방 닫기') : close());
  const askNew = () => (g && g.state.phase !== 'over' ? U.ask('새 게임을 할까요?', '하던 판은 사라져요.', 'start-now', '새 게임') : startGame());

  root.SE_HOST = {
    create, resume, saved,
    kick: (i) => { const uid = seats[i]; if (uid) { kicked.push(uid); seats[i] = null; } onMembers(members); },
    command: {
      'host-start': startGame,
      'host-close': askClose,
      'close-now': close,
      'start-now': startGame,
      undo,
      caught: () => { if (!paused) act({ type: 'caught' }); },
      again: askNew,
      menu: () => U.openDialog(`<h2>메뉴</h2><p class="room-code">방 번호 <b>${room}</b></p>
        <button type="button" class="side" data-do="rules">규칙</button>
        <button type="button" class="side" data-do="jobs">직업</button>
        <button type="button" class="side" data-do="log">기록</button>
        ${root.SE_SOUND.slider()}
        <button type="button" class="side" data-do="again">새 게임</button>
        <button type="button" class="side" data-do="host-close">방 닫기</button>${U.closeButton()}`),
      jobs: () => U.showJobs(g.state.players),
      log: () => U.showLog(g.log),
    },
    askLeave: askClose,
    isOver: () => g && g.state.phase === 'over',
  };
})(globalThis);
