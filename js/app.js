/* 별빛 원정대 - 한 기기 시험 모드: 화면 전환, 입력, 저장, 되돌리기
 * 규칙은 engine.js, 그리기는 stage.js / hand.js 에 있습니다. */
(function (root) {
  const CONFIG = root.SE_CONFIG;
  const E = root.SE_ENGINE;
  const SAVE_KEY = 'starlight-expedition/v1';
  const PREF_KEY = 'starlight-expedition/setup';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // 받침에 맞는 조사: josa('불','은','는') → '불은'
  function josa(word, withFinal, without) {
    const code = word.charCodeAt(word.length - 1) - 0xac00;
    const final = code >= 0 && code <= 11171 ? code % 28 !== 0 : /[0136780lmnr]$/i.test(word);
    return word + (final ? withFinal : without);
  }

  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장 불가 환경 */ } },
    del(key) { try { localStorage.removeItem(key); } catch { /* 저장 불가 환경 */ } },
  };

  let state = null;
  let history = [];   // 되돌리기용
  let log = [];       // [{ turn, lines }]
  let elapsed = 0;    // 실제 플레이 시간(초). 한 번에 5분 넘게 쉰 시간은 빼고 센다
  let last = 0;
  let viewer = 0;
  let picked = [];
  let fresh = [];

  // ---------- 시작 화면 ----------
  function showSetup() {
    $('game').hidden = true;
    $('setup').hidden = false;
    const pref = store.get(PREF_KEY) || {};
    const count = CONFIG.players[pref.count] ? pref.count : CONFIG.defaultPlayers;
    const names = pref.names || [];
    const saved = store.get(SAVE_KEY);
    $('setup').innerHTML = `
      <form class="setup-form">
        <h1>별빛 원정대</h1>
        <p class="lead">별을 삼킨 마왕을 찾아 떠나는 가족 협동 카드게임. 서로 의논해서 적 ${CONFIG.tiers.reduce((n, t) => n + t.count, 0)}명을 물리치세요.</p>
        ${saved && saved.state && saved.state.schema === 1 && saved.state.phase !== 'over' ? '<button type="button" class="main" data-do="resume">하던 게임 이어하기</button>' : ''}
        <fieldset class="count"><legend>몇 명이 하나요?</legend>
          ${Object.keys(CONFIG.players).map((n) => `<label><input type="radio" name="count" value="${n}" ${Number(n) === count ? 'checked' : ''}><span>${n}명</span></label>`).join('')}
        </fieldset>
        <fieldset class="names"><legend>이름 (비워 두면 번호로 표시)</legend>
          ${[0, 1, 2, 3, 4].map((i) => `<input name="name${i}" maxlength="6" autocomplete="off" aria-label="${i + 1}번 이름" placeholder="${i + 1}번" value="${esc(names[i] || '')}" ${i < count ? '' : 'hidden'}>`).join('')}
        </fieldset>
        <button type="submit" class="main">새 게임 시작</button>
        <button type="button" class="link" data-do="rules">규칙 보기</button>
        <p class="note">1단계 시험판이에요. 한 화면에서 모두의 손패를 번갈아 봅니다.</p>
      </form>`;
  }

  function readSetup() {
    const form = $('setup').querySelector('form');
    const count = Number(form.elements.count.value);
    const names = [0, 1, 2, 3, 4].map((i) => form.elements[`name${i}`].value.trim());
    return { count, names };
  }

  function start(count, names, seed) {
    begin(E.createGame(CONFIG, {
      players: count, seed, names: Array.from({ length: count }, (_, i) => names[i] || `${i + 1}번`),
    }));
    log = [{ lines: [`${esc(josa(state.players[state.turn].name, '이', '가'))} 먼저 시작해요.`] }];
    save(); render();
  }

  function begin(next) {
    state = next; history = []; log = []; elapsed = 0; last = Date.now();
    viewer = state.turn; picked = []; fresh = [];
    $('setup').hidden = true;
    $('game').hidden = false;
    scrollTo(0, 0);
  }

  const save = () => store.set(SAVE_KEY, { state, log, elapsed });

  // ---------- 진행 ----------
  function act(action) {
    let result;
    try { result = E.apply(state, action); } catch (e) { news(e.message); return; }
    const now = Date.now();
    history.push({ state, log, elapsed });
    if (history.length > 200) history.shift();
    if (now - last < 300000) elapsed += (now - last) / 1000;
    last = now;
    state = result.state;
    const lines = result.events.map(describe).filter(Boolean);
    if (action.type === 'chooseNext') lines.unshift(`다음 차례는 <b>${esc(state.players[action.player].name)}</b>!`);
    log = [...log, { lines }];
    picked = [];
    viewer = state.turn;
    fresh = result.events.flatMap((e) => (e.type === 'draw' ? e.draws.map((d) => d.card.id) : []));
    if (result.events.some((e) => e.type === 'revive')) fresh = state.players[state.turn].hand.map((c) => c.id);
    save(); render();
    const dmg = result.events.find((e) => e.type === 'damage');
    if (dmg) root.SE_STAGE.hit($('stage'), dmg.amount);
    if (state.phase === 'over') showResult();
  }

  function undo() {
    const prev = history.pop();
    if (!prev) return;
    ({ state, log, elapsed } = prev);
    last = Date.now();
    viewer = state.turn; picked = []; fresh = [];
    if ($('dialog').open) $('dialog').close();
    save(); render();
  }

  // 무슨 일이 있었는지 한 줄로 (손패 내용은 말하지 않음)
  function cardName(c) {
    if (c.kind === 'wild') return '만능';
    const suit = CONFIG.suits[c.suit].name;
    return c.kind === 'ally' ? `${suit} 동료` : c.kind === 'enemy' ? `${c.name}(${c.value})` : `${suit} ${c.value}`;
  }
  function describe(e) {
    const who = e.player === undefined || !state ? '' : esc(josa(state.players[e.player].name, '이', '가'));
    switch (e.type) {
      case 'play': return `${who} <b>${e.cards.map(cardName).join(' + ')}</b> 카드를 냈어요.`;
      case 'pass': return `${who} 패스했어요.`;
      case 'blocked': return `${CONFIG.suits[e.suit].name} 효과는 안 통했어요.`;
      case 'heal': return e.count ? `버린 카드 ${e.count}장이 뽑기 더미로 돌아왔어요.` : '회복할 버린 카드가 없었어요.';
      case 'draw': return e.draws.length ? `모두 합쳐 ${e.draws.length}장을 뽑았어요.` : '뽑은 카드가 없어요.';
      case 'shield': return `적 공격력이 ${josa(String(e.attack), '이', '가')} 됐어요.`;
      case 'damage': return `피해 <b>${e.amount}</b>${e.doubled ? ' (2배)' : ''}!`;
      case 'recruited': return `딱 맞췄어요! <b>${e.enemy}</b> 포섭!`;
      case 'defeated': return `<b>${e.enemy}</b> 처치!`;
      case 'enemy': return `다음 적은 <b>${e.enemy}</b>.`;
      case 'immunityOff': return `적의 면역이 풀렸어요.${e.restored ? ` 막혔던 땅 효과 ${e.restored}도 적용돼요.` : ''}`;
      case 'noCounter': return '적이 힘이 빠져 반격하지 못했어요.';
      case 'counter': return `적의 반격 ${e.attack}!`;
      case 'defend': return `${who} ${e.cards.length}장으로 막았어요.`;
      case 'revive': return `부활! ${who} 새로 ${e.count}장을 뽑았어요.${e.refilled ? ' (버린 더미를 섞어 채웠어요)' : ''}`;
      case 'over': return e.result === 'win' ? '원정 성공!' : '원정 실패.';
      default: return '';
    }
  }

  function news(text) { const el = $('stage').querySelector('.news span'); if (el) el.innerHTML = text; }

  // ---------- 그리기 ----------
  function render() {
    const plan = state.phase === 'play' && picked.length ? E.preview(state, picked) : null;
    const view = {
      state, config: CONFIG, viewer, picked, fresh, plan, esc, josa,
      canUndo: history.length > 0,
      news: log.length ? log[log.length - 1].lines.join(' ') : '',
    };
    const focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset : {};
    root.SE_STAGE.render($('stage'), view);
    root.SE_HAND.render($('hand'), view);
    // 다시 그린 뒤에도 키보드 위치 유지
    const key = ['card', 'tab', 'do', 'next'].find((k) => focus[k] !== undefined);
    if (key) { const el = $('game').querySelector(`[data-${key}="${focus[key]}"]`); if (el) el.focus({ preventScroll: true }); }
  }

  function openDialog(html) {
    const d = $('dialog');
    d.innerHTML = html;
    if (!d.open) d.showModal();
    d.scrollTop = 0;
  }

  function showResult() {
    const win = state.result === 'win';
    const s = state.stats;
    const min = Math.floor(elapsed / 60);
    const beaten = state.enemies.filter((e) => e.outcome).length;
    openDialog(`
      <h2>${win ? '원정 성공!' : '원정 실패'}</h2>
      <p>${win ? '마왕을 물리치고 별을 되찾았어요.' : `${esc(josa(state.players[state.turn].name, '이', '가'))} 버티지 못했어요. 적 ${state.enemies.length}명 중 ${beaten}명을 물리쳤어요.`}</p>
      <dl class="result">
        <div><dt>걸린 시간</dt><dd>${min}분 ${Math.round(elapsed % 60)}초</dd></div>
        <div><dt>차례 수</dt><dd>${s.turns}</dd></div>
        <div><dt>차례당 피해</dt><dd>${(s.damage / Math.max(1, s.turns)).toFixed(1)}</dd></div>
        <div><dt>포섭</dt><dd>${s.recruited}명</dd></div>
      </dl>
      <button type="button" class="main" data-do="again">새 게임</button>
      <button type="button" class="side" data-do="undo">마지막 행동 되돌리기</button>
      <button type="button" class="side" data-do="retry">같은 카드 순서로 다시</button>`);
  }

  function showLog() {
    openDialog(`<h2>기록</h2><ol class="log">${log.map((l) => `<li>${l.lines.join(' ')}</li>`).reverse().join('')}</ol>
      <button type="button" class="main" data-do="close">닫기</button>`);
  }

  function showRules() {
    const s = CONFIG.suits;
    const p = CONFIG.players;
    openDialog(`<h2>규칙</h2>
      <p>적을 차례로 물리치고 마지막 마왕을 쓰러뜨리면 모두 함께 이겨요.</p>
      <h3>내 차례</h3>
      <ol>
        <li><b>카드 내기</b>: 1장, 같은 숫자 여러 장(합 ${CONFIG.sameNumberLimit} 이하), 또는 동료와 카드 1장. 패스해도 되지만, 다른 모두가 이어서 패스했다면 할 수 없어요.</li>
        <li><b>속성 효과</b>: 낸 카드의 합만큼, 낸 속성이 모두 일어나요.</li>
        <li><b>피해</b>: 낸 카드의 합만큼. 체력이 0 이하면 처치하고 같은 사람이 이어서 해요.</li>
        <li><b>반격</b>: 적 공격력 이상이 되도록 손패를 버려요. 못 막으면 져요.</li>
      </ol>
      <h3>속성</h3>
      <ul class="suits">
        <li class="suit-fire"><b>${s.fire.name}</b> 피해 ${CONFIG.fireMultiplier}배</li>
        <li class="suit-water"><b>${s.water.name}</b> 버린 카드를 섞어 뽑기 더미 아래로 되돌리기</li>
        <li class="suit-wind"><b>${s.wind.name}</b> 나부터 돌아가며 한 장씩 뽑기</li>
        <li class="suit-earth"><b>${s.earth.name}</b> 그 적의 공격력 줄이기 (계속 쌓임)</li>
      </ul>
      <p>적에게는 자기와 같은 속성의 효과가 안 통해요. 숫자만큼의 피해는 들어가요.</p>
      <h3>특별한 것</h3>
      <ul>
        <li><b>포섭</b>: 체력을 딱 0으로 만들면 그 적이 뽑기 더미 맨 위로 가요. (${CONFIG.tiers.filter((t) => t.value).map((t) => `${t.name} ${t.value}`).join(', ')})</li>
        <li><b>만능 카드</b>: 적의 면역을 풀고, 반격 없이 다음 차례를 정해요. 한 장만 낼 수 있고 방어 값은 ${CONFIG.wildValue}이에요.</li>
        <li><b>부활 토큰</b>: 모두 합쳐 ${CONFIG.reviveTokens}개. 반격을 못 막을 때 손패를 버리고 새로 가득 뽑아요.</li>
      </ul>
      <p>손패: ${Object.keys(p).map((n) => `${n}명 ${p[n].hand}장`).join(', ')}</p>
      <button type="button" class="main" data-do="close">닫기</button>`);
  }

  // ---------- 입력 ----------
  const COMMAND = {
    rules: showRules,
    log: showLog,
    undo,
    menu: showSetup, // 진행 중인 판은 저장되어 있어 이어하기로 돌아올 수 있음
    close: () => $('dialog').close(),
    follow: () => { viewer = state.turn; render(); },
    play: () => act({ type: 'play', cards: picked }),
    pass: () => act({ type: 'pass' }),
    defend: () => act({ type: 'defend', cards: picked }),
    revive: () => act({ type: 'revive' }),
    again: () => { $('dialog').close(); start(state.players.length, state.players.map((p) => p.name)); },
    retry: () => { $('dialog').close(); start(state.players.length, state.players.map((p) => p.name), state.seed); },
    resume: () => { const s = store.get(SAVE_KEY); begin(s.state); log = s.log || []; elapsed = s.elapsed || 0; render(); },
  };

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.card) {
      picked = picked.includes(d.card) ? picked.filter((id) => id !== d.card) : [...picked, d.card];
      fresh = [];
      render();
    } else if (d.tab !== undefined) { viewer = Number(d.tab); fresh = []; render(); }
    else if (d.next !== undefined) act({ type: 'chooseNext', player: Number(d.next) });
    else if (d.do) COMMAND[d.do]();
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.name !== 'count') return;
    $('setup').querySelectorAll('.names input').forEach((el, i) => { el.hidden = i >= Number(ev.target.value); });
  });
  document.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const pref = readSetup();
    store.set(PREF_KEY, pref);
    start(pref.count, pref.names);
  });
  // 결과 창은 Esc로 닫지 않음 (닫으면 할 수 있는 일이 없음)
  $('dialog').addEventListener('cancel', (ev) => { if (state && state.phase === 'over') ev.preventDefault(); });

  showSetup();
})(globalThis);
