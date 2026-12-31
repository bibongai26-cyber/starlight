/* 별빛 원정대 - 각자의 기기: 내 손패만 보고, 고른 행동을 큰 화면에 보낸다
 * 테스트 플레이에서는 이 기기 한 대가 모든 자리의 손패를 번갈아 본다 */
(function (root) {
  const S = root.SE_SYNC;
  const U = root.SE_UI;
  const { $, esc, store } = U;
  const SAVE_KEY = 'starlight/player/v3';

  let net = null;        // 들어간 방 (net.js)
  let room = null;
  let name = '';
  let pub = null;
  let priv = null;
  let connected = true;
  let waiting = 0;       // 행동을 보내고 답을 기다리는 중 (타이머)
  let seenGame = null;   // 직업 소개를 보여 준 판
  let viewer = 0;        // 지금 보는 자리
  let turn = null;       // 방금 전 차례
  let phase = null;
  let picked = 0;        // 합체나 쉼터에서 고른 사람 수
  let hands = {};        // 자리 → 방금 전 손패의 카드 id
  let fresh = [];        // 새로 뽑은 카드
  let helping = false;   // 도와 달라는 소리를 이미 냈는지
  let short = false;
  let counted = '';
  let ctl = null;
  const sfx = (sound, opt) => root.SE_SOUND.play(sound, opt);
  const buzz = (pattern) => { if (navigator.vibrate && root.SE_SOUND.on()) navigator.vibrate(pattern); };

  const saved = () => { const s = store.get(SAVE_KEY); return s && s.room && Date.now() - s.time < 3 * 3600e3 ? s : null; };
  const forget = () => store.set(SAVE_KEY, { name });
  let kept = 0;
  /** left: 스스로 나갔으면 참. 창이 닫힌 것뿐이면 다시 열 때 바로 돌아간다 */
  const keep = (left) => { kept = Date.now(); store.set(SAVE_KEY, { room, name, time: kept, left: !!left }); };
  const dropped = () => { const s = saved(); return !!s && !s.left && Date.now() - s.time < 30 * 60e3; };
  const playing = () => !!(pub && priv && !pub.lobby && pub.phase !== 'over');

  function form(code) {
    const s = store.get(SAVE_KEY) || {};
    root.SE_MAIN.screen(`
      <form class="setup-form" data-form="join">
        <h1>별빛 원정대</h1>
        <label class="field">방 번호<input name="room" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required value="${esc(code || '')}" placeholder="큰 화면의 숫자 4자리"></label>
        <label class="field">이름<input name="name" maxlength="6" autocomplete="off" value="${esc(s.name || '')}" placeholder="안 써도 됨"></label>
        <button type="submit" class="main">참가</button>
        <button type="button" class="link" data-do="home">처음으로</button>
      </form>`);
  }

  async function join(code, who, patient) {
    root.SE_MAIN.busy('들어가는 중');
    room = code; name = who; pub = null; priv = null; connected = true; seenGame = null; turn = null; hands = {}; fresh = [];
    try {
      net = await root.SE_NET.joinRoom(code, name, { view: onView, link: (yes) => { connected = yes; draw(); }, end: onEnd }, patient);
    } catch (e) {
      room = null; form(code);
      throw e;
    }
    keep();
    U.keepAwake();
    draw();
  }
  const resume = () => { const s = saved(); return s ? join(s.room, s.name, true) : undefined; };

  function onView(nextPub, nextPriv) {
    pub = nextPub; priv = nextPriv;
    clearTimeout(waiting); waiting = 0;
    if (Date.now() - kept > 60e3) keep();
    if (!pub.lobby && priv) {
      const newGame = seenGame !== pub.game;
      const now = Object.fromEntries(priv.seats.map((i) => [i, priv.hands[i].map((c) => c.id)]));
      fresh = newGame ? [] : priv.seats.flatMap((i) => (hands[i] ? now[i].filter((id) => !hands[i].includes(id)) : []));
      hands = now;
      const mine = priv.seats.includes(pub.turn) && pub.phase !== 'over';
      if (newGame || pub.turn !== turn || pub.phase !== phase && !pub.team || !priv.seats.includes(viewer)) {
        viewer = priv.seats.includes(pub.turn) ? pub.turn : priv.seats[0];
      }
      const called = mine && pub.turn !== turn && turn !== null; // 내 차례가 됐거나, 합체가 시작됐거나
      const ring = called || (pub.team && phase !== 'team') || (pub.rest && phase !== 'rest'); // 모두 함께 고를 때도
      if (ring) { sfx('myturn'); if (!pub.test) buzz(80); }
      // 막을 힘이 모자라는 동료를 내가 도울 수 있을 때
      const helpful = pub.needHelp && !mine && !pub.show && !pub.assisted.includes(viewer) && priv.hands[viewer] && priv.hands[viewer].some((c) => c.kind === 'ally' && !['combo', 'taunt'].includes(c.effect));
      if (helpful && !helping) { sfx('help'); buzz([60, 50, 60]); }
      helping = !!helpful;
      if (pub.short && !short && mine) { sfx('nope'); buzz([30, 30, 30]); }
      short = pub.short;
      if (pub.count && pub.count !== counted) buzz(pub.count === '셋!' ? 160 : 50);
      counted = pub.count;
      if (pub.phase === 'over' && phase && phase !== 'over') { // 끝: 이기면 내 화면에도 색종이
        if (pub.result === 'win') { root.SE_FX.confetti(70, { left: 0, top: 0, width: innerWidth }); buzz([80, 60, 80, 60, 200]); } else buzz(300);
      }
      // 테스트 플레이의 합체: 한 사람이 고르면(또는 낼 카드가 없는 사람이 시작했으면) 아직 안 고른 사람 손패로
      if (pub.test && pub.team && (pub.team.done.length > picked || !pub.team.need.includes(viewer))) viewer = U.nextPicker({ team: { need: pub.team.need, cards: priv.team }, turn: pub.turn }, viewer);
      if (pub.test && pub.rest && Object.keys(pub.rest.picks).length > picked) viewer = U.nextPicker({ rest: pub.rest, players: pub.players, turn: pub.turn }, viewer);
      picked = pub.team ? pub.team.done.length : pub.rest ? Object.keys(pub.rest.picks).length : 0;
      turn = pub.turn; phase = pub.phase;
    }
    draw();
  }

  function onEnd(why) {
    root.SE_MAIN.guard(false);
    if (why === 'closed') forget(); // 다른 창으로 옮긴 경우에는 그 창이 쓰고 있다
    room = null; net = null;
    U.closeDialog();
    root.SE_MAIN.notice('', true);
    message(why === 'closed' ? '방이 닫혔어요' : '다른 창에서 이어서 하고 있어요');
  }

  function send(body, seat) {
    if (!pub || !net) return;
    if (!net.send({ ...body, seat: seat === undefined ? viewer : seat, rev: pub.rev })) { root.SE_MAIN.notice('큰 화면과 다시 잇는 중', true); return; }
    if (!['offer', 'join', 'rest'].includes(body.type)) { // 답이 올 때까지 다시 누르지 못하게. 답이 없으면 2.5초 뒤 풀림
      clearTimeout(waiting);
      waiting = setTimeout(() => { waiting = 0; draw(); }, 2500);
      draw();
    }
  }

  function draw() {
    if (!room) return;
    root.SE_MAIN.notice(connected || !pub ? '' : '큰 화면과 다시 잇는 중', true);
    if (!pub || !priv || pub.lobby) { lobby(); return; }
    const state = S.clientState(pub, priv);
    if (!ctl) {
      ctl = root.SE_HANDCTL.create($('hand'), {
        online: true, onAction: send, onOffer: (card, seat) => send({ type: 'offer', card }, seat), onJoin: (card, seat) => send({ type: 'join', card }, seat), onRest: (pick, seat) => send({ type: 'rest', pick }, seat),
        onTab: (i) => { viewer = i; fresh = []; draw(); },
      });
    }
    root.SE_MAIN.game('hand');
    ctl.set({ state, viewer, all: pub.test, offers: state.offers, needHelp: pub.needHelp, count: pub.count, short: pub.short, paused: pub.paused, waiting: !!waiting, fresh });
    if (seenGame !== pub.game) { seenGame = pub.game; U.showJobs(pub.test ? state.players : [state.players[viewer]], true); }
  }

  const message = (text, buttons) => root.SE_MAIN.screen(`<div class="setup-form waiting-room"><h1>별빛 원정대</h1><p>${text}</p>${buttons || ''}<button type="button" class="link" data-do="player-leave">나가기</button></div>`);
  function lobby() {
    seenGame = null; hands = {}; turn = null;
    if (!pub) message('큰 화면을 기다리는 중');
    else if (pub.lobby && priv) {
      root.SE_MAIN.screen(`<div class="setup-form waiting-room"><h1>별빛 원정대</h1><p class="big-name">${pub.test ? '테스트 플레이' : esc(pub.names[priv.seats[0]])}</p>
        <p>${pub.open.length ? `${pub.count}명 중 ${pub.count - pub.open.length}명 모임` : '모두 모였다. 큰 화면에서 출발!'}</p><button type="button" class="link" data-do="player-leave">나가기</button></div>`);
    } else if (pub.lobby) message('자리가 없어요. 큰 화면을 확인해 주세요.');
    else if (pub.open.length) { // 진행 중에 들어온 기기: 끊긴 사람의 자리를 이어받기
      const claim = (i, text) => `<button type="button" class="main" data-claim="${i}">${text}</button>`;
      message(pub.test ? '하던 테스트 플레이가 있어요' : '누구의 손패를 이어받을까요?', pub.test ? claim(0, '이어받기') : pub.open.map((i) => claim(i, esc(pub.players[i].name))).join(''));
    } else message('이미 모두 원정 중이에요.');
  }

  // 하던 판이 있으면 첫 화면에 "게임으로 돌아가기"를 남긴다
  function leave() {
    if (net) net.leave();
    if (!pub || playing()) keep(true); else forget();
    U.closeDialog();
    net = null; room = null;
    root.SE_MAIN.notice('', true);
    root.SE_MAIN.home();
  }

  const askLeave = () => (playing() ? U.ask('게임에서 나갈까요?', '나가면 모두의 게임이 멈춰요. 첫 화면에서 바로 돌아올 수 있어요.', 'leave-now', '나가기') : leave());

  root.SE_PLAYER = {
    form, join, resume, saved, dropped,
    claim: (i) => net.claim(i),
    askLeave,
    command: {
      'player-leave': askLeave,
      'leave-now': leave,
      menu: () => U.openDialog(`<h2>메뉴</h2><p class="room-code">방 번호 <b>${room}</b></p>
        <button type="button" class="side" data-do="rules">규칙</button>
        <button type="button" class="side" data-do="jobs">직업</button>
        ${root.SE_SOUND.slider()}
        <button type="button" class="side" data-do="player-leave">나가기</button>${U.closeButton()}`),
      jobs: () => U.showJobs(pub.players),
    },
    isOver: () => false,
  };
})(globalThis);
