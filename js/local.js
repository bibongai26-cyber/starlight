/* 별빛 원정대 - 한 기기 모드: 전장과 손패를 한 화면에서. 인터넷 없이 혼자 시험하거나 연습할 때
 * 동료 카드는 위쪽 이름을 눌러 그 사람의 손패로 가서 직접 눌러야 보태진다 */
(function (root) {
  const CONFIG = root.SE_CONFIG;
  const E = root.SE_ENGINE;
  const S = root.SE_SYNC;
  const U = root.SE_UI;
  const { $, esc, store } = U;
  const SAVE_KEY = 'starlight/local/v6';
  const PREF_KEY = 'starlight/setup';

  let state = null;
  let history = [];   // 되돌리기용
  let log = [];
  let elapsed = 0;    // 실제 플레이 시간(초). 한 번에 5분 넘게 쉰 시간은 빼고 센다
  let last = 0;
  let viewer = 0;
  let fresh = [];
  let lastPlay = null;
  let offers = [];    // 보태겠다고 내놓은 동료 카드 [{ player, card }]
  let short = false;  // 방금 막기가 모자랐음
  let ctl = null;
  let show = null;    // 연출 (show.js)
  let showing = null; // 연출 중: 손패에 보여 줄 행동하기 전의 state
  const count3 = U.countdown(() => draw(), () => act({ type: 'strike' })); // 합체 공격: 하나, 둘, 셋!

  const saved = () => { const s = store.get(SAVE_KEY); return s && s.state && s.state.schema === E.SCHEMA && s.state.phase !== 'over' ? s : null; };
  const save = () => store.set(SAVE_KEY, { state, log, elapsed, lastPlay });

  function setup() {
    const pref = store.get(PREF_KEY) || {};
    const count = CONFIG.players[pref.count] ? pref.count : CONFIG.defaultPlayers;
    const names = pref.names || [];
    root.SE_MAIN.screen(`
      <form class="setup-form" data-form="local">
        <h1>별빛 원정대</h1>
        ${root.SE_MAIN.countField(count)}
        <fieldset class="names" aria-label="이름">
          ${[0, 1, 2, 3, 4].map((i) => `<input name="name${i}" maxlength="6" autocomplete="off" aria-label="${i + 1}번 이름" placeholder="이름 ${i + 1}" value="${esc(names[i] || '')}" ${i < count ? '' : 'hidden'}>`).join('')}
        </fieldset>
        <button type="submit" class="main">시작</button>
        ${saved() ? '<button type="button" class="side" data-do="local-resume">이어하기</button>' : ''}
        <button type="button" class="link" data-do="home">처음으로</button>
      </form>`);
  }

  function submit(form) {
    const count = Number(form.elements.count.value);
    const names = [0, 1, 2, 3, 4].map((i) => form.elements[`name${i}`].value.trim());
    store.set(PREF_KEY, { count, names });
    start(count, names);
  }

  function open() {
    root.SE_SOUND.full();
    root.SE_MAIN.game('both');
    if (!show) show = root.SE_SHOW.create($('stage'));
    endShow();
    if (!ctl) ctl = root.SE_HANDCTL.create($('hand'), { onAction: act, onOffer: offer, onJoin: (card, player) => act({ type: 'join', player, card }), onRest: (pick, player) => act({ type: 'rest', player, pick }), onTab: (i) => { viewer = i; fresh = []; draw(); }, onChange: (plan) => { if (!showing) drawStage(plan); } });
    ctl.reset();
    offers = [];
    last = Date.now();
  }

  const endShow = () => { if (show) show.stop(); showing = null; };

  function start(count, names) {
    state = E.createGame(CONFIG, { players: count, names: Array.from({ length: count }, (_, i) => names[i] || `${i + 1}번`) });
    history = []; log = [U.openingLine(state)]; elapsed = 0; lastPlay = null; fresh = []; viewer = state.turn;
    open(); save(); draw(); show.intro(state); U.showJobs(state.players, true);
  }
  function resume() {
    const s = saved();
    if (!s) return;
    ({ state, log, elapsed, lastPlay } = s);
    history = []; fresh = []; viewer = state.turn;
    open(); draw();
  }

  function offer(id, player) {
    const mine = id && E.assistOptions(state).find((h) => h.player === player && h.card.id === id);
    offers = [...offers.filter((o) => o.player !== player), ...(mine ? [mine] : [])];
    if (mine) root.SE_SOUND.play('offer');
    short = false;
    draw();
  }

  function act(action) {
    if (showing) return;
    U.addAssists(state, action, offers);
    if (action.type === 'defend' && !U.canBlock(state, action, short)) { short = true; root.SE_SOUND.play('nope'); draw(); return; }
    const before = state; const from = viewer;
    let result;
    try { result = E.apply(state, action); } catch { return; } // 누를 수 없는 행동은 버튼이 막고 있음
    const now = Date.now();
    if (!U.quiet(action, state)) history.push({ state, log, elapsed, lastPlay });
    if (action.type === 'cancel') history.pop();
    if (history.length > 200) history.shift();
    if (now - last < 300000) elapsed += (now - last) / 1000;
    last = now;
    const { events } = result;
    state = result.state;
    if (events.some((e) => e.type !== 'team')) log = [...log, U.logLine(state, action, events)];
    lastPlay = U.lastPlayOf(events, lastPlay);
    if (action.type === 'join' || (action.type === 'rest' && state.rest)) { if (action.card || action.pick) viewer = U.nextPicker(state, viewer); } else viewer = state.team && !state.team.need.includes(state.turn) ? U.nextPicker(state, state.turn) : state.turn; // 함께 고를 때는 아직 안 고른 사람 차례로
    fresh = events.flatMap((e) => ({ draw: () => e.draws.map((d) => d.card), rest: () => [...e.draws, ...e.gifts].map((d) => d.card), back: () => e.cards, revive: () => [...state.players[e.player].hand, ...e.draws.map((d) => d.card)] }[e.type] || (() => []))()).map((c) => c.id);
    short = false;
    save();
    if (action.type === 'join' && action.card) root.SE_SOUND.play('ready');
    if (action.type === 'rest' && action.pick) root.SE_SOUND.play('choose');
    if (!events.length || action.type === 'team') { ctl.reset(); draw(); if (events.length) show.run({ before, after: state, events, redraw: () => drawStage(null), done: () => {} }); return; }
    // 전장에서 장면을 보여 주는 동안 손패는 기다린다
    const [nextViewer, nextFresh] = [viewer, fresh]; const gone = S.goneCards(events);
    showing = { ...before, show: true, players: before.players.map((p) => ({ ...p, hand: p.hand.filter((c) => !gone.includes(c.id)) })) };
    viewer = from; fresh = []; offers = [];
    draw();
    show.run({ before, after: state, events, redraw: () => drawStage(null), done: () => { showing = null; viewer = nextViewer; fresh = nextFresh; ctl.reset(); draw(); showResult(); } });
  }
  function showResult() {
    if (state.phase === 'over') U.openDialog(`${U.resultHtml(state, elapsed)}<button type="button" class="main" data-do="again">새 게임</button><button type="button" class="side" data-do="undo">되돌리기</button>`, state.result);
  }

  function undo() {
    const prev = history.pop();
    if (!prev) return;
    endShow();
    ({ state, log, elapsed, lastPlay } = prev);
    last = Date.now(); viewer = state.turn; fresh = []; offers = [];
    U.closeDialog(); ctl.reset(); save(); draw();
  }

  function draw() {
    const ok = E.assistOptions(state);
    offers = offers.filter((o) => ok.some((h) => h.player === o.player && h.card.id === o.card.id));
    count3.watch(E.teamReady(state));
    ctl.set({ state: showing || state, viewer, fresh, short, offers: offers.map((o, i) => ({ ...S.hideOffers(offers)[i], id: o.card.id })), needHelp: S.needHelp(showing || state), count: count3.word() });
  } // 손패를 그리면 onChange 로 전장도 그려진다
  const drawStage = (plan) => {
    root.SE_STAGE.render($('stage'), { state, config: CONFIG, plan, last: lastPlay, canUndo: history.length > 0, count: count3.word() });
    show.settle(state);
  };

  const goHome = () => { count3.stop(); endShow(); root.SE_MAIN.home(); };
  const askLeave = () => U.ask('게임에서 나갈까요?', '하던 판은 저장되어 있어서 이어서 할 수 있어요.', 'leave-now', '나가기');

  root.SE_LOCAL = {
    setup, submit, resume,
    command: {
      undo,
      home: () => (state && state.phase !== 'over' && !$('game').hidden ? askLeave() : goHome()),
      'leave-now': goHome,
      again: () => { U.closeDialog(); start(state.players.length, state.players.map((p) => p.name)); },
      menu: () => U.openDialog(`<h2>메뉴</h2>
        <button type="button" class="side" data-do="rules">규칙</button>
        <button type="button" class="side" data-do="jobs">직업</button>
        <button type="button" class="side" data-do="log">기록</button>
        ${root.SE_SOUND.slider()}
        <button type="button" class="side" data-do="home">처음으로</button>${U.closeButton()}`),
      jobs: () => U.showJobs(state.players),
      log: () => U.showLog(log),
    },
    askLeave: () => ($('game').hidden ? goHome() : askLeave()),
    isOver: () => state && state.phase === 'over',
  };
})(globalThis);
