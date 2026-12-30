/* 별빛 원정대 - 각자의 기기: 내 손패만 보고, 고른 행동을 큰 화면에 보낸다 */
(function (root) {
  const S = root.SE_SYNC;
  const U = root.SE_UI;
  const { $, esc, store } = U;
  const SAVE_KEY = 'starlight/player/v1';

  let net = null;
  let room = null;
  let name = '';
  let pub = null;
  let priv = null;
  let connected = true;
  let alive = true;      // 큰 화면이 켜져 있는지
  let waiting = 0;       // 행동을 보내고 답을 기다리는 중 (타이머)
  let seenGame = null;   // 직업 소개를 보여 준 판
  let handIds = [];
  let wasMyTurn = false;
  let hadGame = false;   // 방 정보를 한 번이라도 받았는지 (그 뒤 사라지면 방이 닫힌 것)
  let stop = [];
  let ctl = null;

  const saved = () => { const s = store.get(SAVE_KEY); return s && Date.now() - s.time < 12 * 3600e3 ? s : null; };

  function form(code) {
    const s = store.get(SAVE_KEY) || {};
    root.SE_MAIN.screen(`
      <form class="setup-form" data-form="join">
        <h1>별빛 원정대</h1>
        <label class="field">방 번호<input name="room" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required value="${esc(code || '')}" placeholder="큰 화면의 숫자 4자리"></label>
        <label class="field">이름<input name="name" maxlength="6" autocomplete="off" required value="${esc(s.name || '')}" placeholder="여섯 글자까지"></label>
        <button type="submit" class="main">참가</button>
        <button type="button" class="link" data-do="home">처음으로</button>
      </form>`);
  }

  async function join(code, who) {
    root.SE_MAIN.busy('들어가는 중');
    net = await root.SE_NET.connect();
    if (!(await net.roomExists(code))) { form(code); throw new Error(`${code}번 방이 없어요. 큰 화면의 번호를 확인해 주세요.`); }
    room = code; name = who; pub = null; priv = null; seenGame = null; handIds = []; wasMyTurn = false; hadGame = false;
    await net.join(room, name);
    store.set(SAVE_KEY, { room, name, time: Date.now() });
    stop.forEach((f) => f());
    stop = [
      net.memberPresence(room),
      net.onConnection((yes) => { connected = yes; draw(); }),
      net.onAlive(room, (on) => { alive = on !== false; draw(); }),
      net.onPublic(room, (p) => { pub = p; if (p) hadGame = true; clearTimeout(waiting); waiting = 0; draw(); }),
      net.onPrivate(room, (p) => { priv = p; draw(); }),
    ];
    U.keepAwake();
  }
  const resume = () => { const s = saved(); return s ? join(s.room, s.name) : undefined; };

  function send(body) {
    if (!pub) return;
    if (body.type !== 'offer') { // 답이 올 때까지 다시 누르지 못하게. 답이 없으면 2.5초 뒤 풀림
      clearTimeout(waiting);
      waiting = setTimeout(() => { waiting = 0; draw(); }, 2500);
    }
    net.send(room, { ...body, rev: pub.rev }).catch(() => root.SE_MAIN.notice('보내지 못했어요. 연결을 확인해 주세요.'));
    draw();
  }

  function draw() {
    if (!room) return;
    root.SE_MAIN.notice(!connected ? '연결이 끊겼어요. 다시 잇는 중' : !alive && pub ? '큰 화면이 꺼져 있어요' : '', true);
    if (pub && priv && pub.rev !== priv.rev) return; // 공개 정보와 손패가 같은 번호로 다 올 때까지 기다림
    if (pub === null || priv === null || pub.lobby) { lobby(); return; }
    const state = S.clientState(pub, priv);
    const me = priv.seat;
    if (!ctl) ctl = root.SE_HANDCTL.create($('hand'), { online: true, onAction: send, onOffer: (card) => send({ type: 'offer', card }) });
    root.SE_MAIN.game('hand');
    const ids = priv.hand.map((c) => c.id);
    const fresh = handIds.length && seenGame === pub.game ? ids.filter((id) => !handIds.includes(id)) : [];
    handIds = ids;
    ctl.set({ state, viewer: me, offers: pub.offers, needHelp: pub.needHelp, waiting: !!waiting, fresh });
    const mine = state.turn === me && state.phase !== 'over';
    if (mine && !wasMyTurn && pub.players.length > 1 && navigator.vibrate) navigator.vibrate(80);
    wasMyTurn = mine;
    if (seenGame !== pub.game) { seenGame = pub.game; U.showJobs([state.players[me]], true); }
  }

  function lobby() {
    seenGame = null; handIds = [];
    let body;
    if (pub === null && hadGame) { store.set(SAVE_KEY, { name }); body = '<p>방이 닫혔어요</p>'; }
    else if (pub === null) body = '<p>큰 화면을 기다리는 중</p>';
    else if (priv && pub.lobby) body = `<p class="big-name">${esc(name)}</p><p>${pub.open.length ? `${pub.count}명 중 ${pub.count - pub.open.length}명 모임` : '모두 모였다. 큰 화면에서 출발!'}</p>`;
    else if (pub.lobby) body = '<p>자리가 없어요. 큰 화면을 확인해 주세요.</p>';
    else if (pub.open.length) { // 진행 중에 들어온 기기: 끊긴 사람의 자리를 이어받기
      body = `<p>누구의 손패를 이어받을까요?</p>${pub.open.map((i) => `<button type="button" class="main" data-claim="${i}">${esc(pub.players[i].name)}</button>`).join('')}`;
    } else body = '<p>이미 모두 원정 중이에요.</p>';
    root.SE_MAIN.screen(`<div class="setup-form waiting-room"><h1>별빛 원정대</h1>${body}<button type="button" class="link" data-do="player-leave">나가기</button></div>`);
  }

  async function leave() {
    stop.forEach((f) => f()); stop = [];
    store.set(SAVE_KEY, { name });
    try { await net.leave(room); } catch { /* 이미 사라진 방 */ }
    room = null;
    root.SE_MAIN.notice('', true);
    root.SE_MAIN.home();
  }

  root.SE_PLAYER = {
    form, join, resume, saved: () => { const s = saved(); return s && s.room ? s : null; },
    claim: (i) => net.join(room, pub.players[i].name || name, i),
    command: {
      'player-leave': leave,
      menu: () => U.openDialog(`<h2>메뉴</h2><p class="room-code">방 번호 <b>${room}</b></p>
        <button type="button" class="side" data-do="rules">규칙</button>
        <button type="button" class="side" data-do="jobs">직업</button>
        <button type="button" class="side" data-do="player-leave">나가기</button>${U.closeButton()}`),
      jobs: () => U.showJobs(pub.players),
    },
    isOver: () => false,
  };
})(globalThis);
