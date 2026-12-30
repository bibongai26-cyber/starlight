/* 별빛 원정대 - 한 기기 시험 모드: 화면 전환, 입력, 저장, 되돌리기
 * 규칙은 engine.js, 그리기는 stage.js / hand.js 에 있습니다. */
(function (root) {
  const CONFIG = root.SE_CONFIG;
  const E = root.SE_ENGINE;
  const SAVE_KEY = 'starlight/v4';
  const PREF_KEY = 'starlight/setup';
  const { icon } = root.SE_ART;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  root.SE_ESC = esc;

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
  let mode = null;     // 능력을 쓰는 중: null | 'mage' | 'shaman' | 'give'
  let suit = null;     // 마법사가 고른 속성
  let helpers = [];    // 보탤 동료 카드 [{ player, card }]
  let lastPlay = null; // 전장에 보여 줄 방금 낸 카드
  const resetPick = () => { picked = []; fresh = []; mode = null; suit = null; helpers = []; };

  // ---------- 시작 화면 ----------
  function showSetup() {
    $('game').hidden = true;
    $('setup').hidden = false;
    const pref = store.get(PREF_KEY) || {};
    const count = CONFIG.players[pref.count] ? pref.count : CONFIG.defaultPlayers;
    const names = pref.names || [];
    const saved = store.get(SAVE_KEY);
    const resumable = saved && saved.state && saved.state.schema === E.SCHEMA && saved.state.phase !== 'over';
    $('setup').innerHTML = `
      <form class="setup-form">
        <h1>별빛 원정대</h1>
        <fieldset class="count" aria-label="인원">
          ${Object.keys(CONFIG.players).map((n) => `<label><input type="radio" name="count" value="${n}" ${Number(n) === count ? 'checked' : ''}><span>${n}명</span></label>`).join('')}
        </fieldset>
        <fieldset class="names" aria-label="이름">
          ${[0, 1, 2, 3, 4].map((i) => `<input name="name${i}" maxlength="6" autocomplete="off" aria-label="${i + 1}번 이름" placeholder="이름 ${i + 1}" value="${esc(names[i] || '')}" ${i < count ? '' : 'hidden'}>`).join('')}
        </fieldset>
        <button type="submit" class="main">시작</button>
        ${resumable ? '<button type="button" class="side" data-do="resume">이어하기</button>' : ''}
        <button type="button" class="link" data-do="rules">규칙</button>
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
    log = [{ lines: [`${esc(josa(state.players[state.turn].name, '이', '가'))} 먼저 시작한다.`] }];
    save(); render(); showJobs(true);
  }

  function begin(next) {
    state = next; history = []; log = []; elapsed = 0; last = Date.now();
    viewer = state.turn; lastPlay = null; resetPick();
    $('setup').hidden = true;
    $('game').hidden = false;
    scrollTo(0, 0);
  }

  const save = () => store.set(SAVE_KEY, { state, log, elapsed, lastPlay });

  // ---------- 진행 ----------
  function act(action) {
    let result;
    try { result = E.apply(state, action); } catch { return; } // 누를 수 없는 행동은 버튼이 막고 있음
    const now = Date.now();
    history.push({ state, log, elapsed, lastPlay });
    if (history.length > 200) history.shift();
    if (now - last < 300000) elapsed += (now - last) / 1000;
    last = now;
    state = result.state;
    const lines = result.events.map(describe).filter(Boolean);
    if (action.type === 'chooseNext') lines.unshift(`다음 차례는 <b>${esc(state.players[action.player].name)}</b>!`);
    log = [...log, { lines }];
    resetPick();
    viewer = state.turn;
    const find = (type) => result.events.find((e) => e.type === type);
    if (find('play')) lastPlay = { cards: find('play').cards, suit: find('play').suit, assists: find('play').assists, heal: (find('heal') || {}).count, draw: ((find('draw') || {}).draws || []).length };
    if (find('pass')) lastPlay = { pass: true };
    fresh = result.events.flatMap((e) => (e.type === 'draw' ? e.draws.map((d) => d.card.id) : []));
    if (result.events.some((e) => e.type === 'revive')) fresh = state.players[state.turn].hand.map((c) => c.id);
    save(); render();
    if (find('damage')) root.SE_STAGE.hit($('stage'), find('damage').amount);
    if (state.phase === 'over') showResult();
  }

  function undo() {
    const prev = history.pop();
    if (!prev) return;
    ({ state, log, elapsed, lastPlay } = prev);
    last = Date.now();
    viewer = state.turn; resetPick();
    if ($('dialog').open) $('dialog').close();
    save(); render();
  }

  // 무슨 일이 있었는지 한 줄로 (손패 내용은 말하지 않음)
  function cardName(c) {
    if (c.kind === 'skill') return CONFIG.skills[c.skill].name;
    if (c.kind === 'enemy') return `${c.name} ${c.value}`;
    const fx = c.effect ? CONFIG.effects[c.effect].name : '';
    return c.suit ? `${CONFIG.suits[c.suit].name} ${c.value}${fx ? `(${fx})` : ''}` : fx;
  }
  const helpText = (list) => list.map((h) => ` ${esc(state.players[h.player].name)}의 <b>${cardName(h.card)}</b> 지원!`).join('');
  function describe(e) {
    const name = (i) => esc(state.players[i].name);
    const who = e.player === undefined ? '' : esc(josa(state.players[e.player].name, '이', '가'));
    switch (e.type) {
      case 'play': return `${who} <b>${e.cards.map(cardName).join(' + ')}</b>${e.suit ? ` (${CONFIG.suits[e.suit].name} 속성으로)` : ''} 카드를 냈다.${helpText(e.assists)}`;
      case 'pass': return `${who} 패스했다.`;
      case 'give': return `${who} ${name(e.to)}에게 카드 1장을 줬다.`;
      case 'arrange': return `${who} 다음 카드를 미리 봤다.`;
      case 'hex': return `${who} 적의 속성을 바꿨다: <b>${CONFIG.suits[e.suit].name}</b>.`;
      case 'brew': return `${who} 카드 1장을 바꿨다.`;
      case 'gamble': return `${who} 손패를 모두 바꿨다.`;
      case 'heal': return e.count ? `버린 카드 ${e.count}장이 뽑기 더미로.` : '';
      case 'draw': return e.draws.length ? `카드 ${e.draws.length}장을 뽑았다.` : '';
      case 'shield': return `적 공격력 ${e.attack}.`;
      case 'stun': return '적의 반격이 약해졌다.';
      case 'damage': return `피해 <b>${e.amount}</b>.`;
      case 'recruited': return `<b>${esc(e.enemy)}</b> 포섭!`;
      case 'defeated': return `<b>${esc(e.enemy)}</b> 처치!`;
      case 'enemy': return `다음 적은 <b>${esc(e.enemy)}</b>.`;
      case 'noCounter': return '적은 반격하지 못했다.';
      case 'counter': return `적의 반격 ${e.attack}!`;
      case 'defend': return `${who} ${e.cards.length ? `${e.cards.length}장으로` : '카드 없이'} 막았다.${helpText(e.assists)}`;
      case 'revive': return `${who} 부활해 ${e.count}장을 뽑았다.${e.fromDiscard ? ` (버린 더미에서 ${e.fromDiscard}장)` : ''}`;
      case 'over': return e.result === 'win' ? '원정 성공!' : '원정 실패.';
      default: return '';
    }
  }

  // ---------- 그리기 ----------
  function render() {
    const plan = state.phase === 'play' && picked.length ? E.preview(state, picked, { suit, assists: helpers }) : null;
    const defense = state.phase === 'defend' ? E.defensePlan(state, picked, helpers) : null;
    const view = {
      state, config: CONFIG, viewer, picked, fresh, plan, defense, mode, suit, helpers,
      canUndo: history.length > 0, last: lastPlay,
    };
    const focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset : {};
    root.SE_STAGE.render($('stage'), view);
    root.SE_HAND.render($('hand'), view);
    // 다시 그린 뒤에도 키보드 위치 유지
    const key = ['card', 'tab', 'do', 'next', 'suit', 'assist'].find((k) => focus[k] !== undefined);
    if (key) { const el = $('game').querySelector(`button[data-${key}="${focus[key]}"]`); if (el) el.focus({ preventScroll: true }); }
  }

  function openDialog(html) {
    const d = $('dialog');
    d.innerHTML = html;
    if (!d.open) d.showModal();
    d.scrollTop = 0;
  }

  function showResult() {
    const win = state.result === 'win';
    openDialog(`
      <h2>${win ? '원정 성공' : '원정 실패'}</h2>
      <dl class="result">
        <div><dt>시간</dt><dd>${Math.floor(elapsed / 60)}분</dd></div>
        <div><dt>차례</dt><dd>${state.stats.turns}</dd></div>
        <div><dt>포섭</dt><dd>${state.stats.recruited}</dd></div>
      </dl>
      <button type="button" class="main" data-do="again">새 게임</button>
      <button type="button" class="side" data-do="undo">되돌리기</button>`);
  }

  function showMenu() {
    openDialog(`<h2>메뉴</h2>
      <button type="button" class="side" data-do="rules">규칙</button>
      <button type="button" class="side" data-do="jobs">직업</button>
      <button type="button" class="side" data-do="log">기록</button>
      <button type="button" class="side" data-do="home">처음으로</button>
      <button type="button" class="main" data-do="close">닫기</button>`);
  }

  function showJobs(starting) {
    openDialog(`<h2>${starting ? '우리 원정대' : '직업'}</h2>
      <ul class="jobs">${state.players.map((p) => `<li>${icon(p.job)}<div><b>${esc(p.name)}</b> ${CONFIG.jobs[p.job].name}<p>${CONFIG.jobs[p.job].text}</p></div></li>`).join('')}</ul>
      <button type="button" class="main" data-do="close">${starting ? '출발!' : '닫기'}</button>`);
  }

  function showLog() {
    openDialog(`<h2>기록</h2><ol class="log">${log.map((l) => `<li>${l.lines.join(' ')}</li>`).reverse().join('')}</ol>
      <button type="button" class="main" data-do="close">닫기</button>`);
  }

  // 상성 바퀴: 화살표 방향이 이기는 쪽
  function wheel() {
    const ids = Object.keys(CONFIG.suits);
    const order = [ids[0]];
    while (order.length < ids.length) order.push(CONFIG.suits[order[order.length - 1]].beats);
    const at = (i, r) => { const a = (i / order.length) * 2 * Math.PI - Math.PI / 2; return [130 + r * Math.cos(a), 118 + r * Math.sin(a)]; };
    const arrows = order.map((_, i) => { const [x1, y1] = at(i + 0.27, 82); const [x2, y2] = at(i + 0.73, 82); return `<path d="M${x1} ${y1}A82 82 0 0 1 ${x2} ${y2}" marker-end="url(#arrow)"/>`; }).join('');
    const nodes = order.map((s, i) => { const [x, y] = at(i, 82); return `<g class="node suit-${s}" transform="translate(${x - 21} ${y - 21})"><circle cx="21" cy="21" r="21"/><g transform="translate(9 9) scale(.047)">${root.SE_ICONS[s]}</g></g>`; }).join('');
    return `<svg class="wheel" viewBox="0 0 260 236" role="img" aria-label="${order.map((s) => CONFIG.suits[s].name).join(' 이김 ')} 이김 ${CONFIG.suits[order[0]].name}">
      <defs><marker id="arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#5a4a33" stroke="none"/></marker></defs>
      <g fill="none" stroke="#5a4a33" stroke-width="3">${arrows}</g>${nodes}
      <text x="130" y="114">▲ ×${CONFIG.affinity.strong}</text><text x="130" y="138">▼ ×${CONFIG.affinity.weak}</text></svg>`;
  }

  function showRules() {
    const row = (name, title, text, cls) => `<li><span class="badge ${cls || ''}">${icon(name)}</span><div><b>${title}</b><p>${text}</p></div></li>`;
    openDialog(`<h2>규칙</h2>
      <ul class="guide">
        ${row('damage', '카드 내기', '1장, 또는 같은 숫자를 종류와 속성에 상관없이 한꺼번에')}
        ${row('defense', '막기', '적 공격력만큼 손패를 버린다. 못 막으면 진다')}
        ${row('heart', '포섭', '체력을 딱 0으로 만들면 그 적이 우리 카드가 된다')}
        ${row('revive', '부활', `모두 합쳐 ${CONFIG.reviveTokens}번. 못 막을 때 손패를 새로 뽑는다`)}
      </ul>
      <h3>상성</h3>${wheel()}
      <h3>카드</h3>
      <ul class="guide">
        ${row('fire', '일반', '속성과 숫자만 있는 카드', 'paper')}
        ${row('heal', '특수', '속성과 숫자에 추가 효과가 하나 더', 'suit-fire')}
        ${row('ally', '동료', '다른 사람이 낼 때나 막을 때, 한 사람이 한 차례에 1장. 숫자 1~3, 또는 피해 없는 효과', 'ally')}
        ${row('wild', `스킬: ${CONFIG.skills.wild.name}`, CONFIG.skills.wild.text, 'skill')}
      </ul>
      <h3>추가 효과</h3>
      <ul class="guide">${Object.entries(CONFIG.effects).map(([id, e]) => row(id, e.name, e.text)).join('')}</ul>
      <p class="fine">크기는 함께 낸 카드의 합계. 막을 때는 막은 카드의 합계.</p>
      <button type="button" class="main" data-do="close">닫기</button>
      <p class="fine">적 그림: <a href="https://www.wesnoth.org" target="_blank" rel="noopener">The Battle for Wesnoth</a>의 doofus-01, Emilien Rotival 외, 색 수정 (CC BY-SA 4.0)<br>아이콘: <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a> (CC BY 3.0)</p>`);
  }

  // ---------- 입력 ----------
  const COMMAND = {
    rules: showRules,
    log: showLog,
    undo,
    menu: showMenu,
    jobs: () => showJobs(false),
    home: () => { $('dialog').close(); showSetup(); }, // 진행 중인 판은 저장되어 있어 이어하기로 돌아올 수 있음
    close: () => $('dialog').close(),
    follow: () => { viewer = state.turn; render(); },
    play: () => act({ type: 'play', cards: picked, ...(suit ? { suit } : {}), ...(helpers.length ? { assists: helpers } : {}) }),
    pass: () => act({ type: 'pass' }),
    defend: () => act({ type: 'defend', cards: picked, ...(helpers.length ? { assists: helpers } : {}) }),
    revive: () => act({ type: 'revive' }),
    arrange: () => act({ type: 'arrange', order: [...picked, ...E.scouted(state).map((c) => c.id).filter((id) => !picked.includes(id))] }),
    ability: () => {
      const { job } = state.players[state.turn];
      if (job === 'scout') { act({ type: 'scout' }); return; }
      if (job === 'gambler') { act({ type: 'gamble' }); return; }
      if (job === 'alchemist') { act({ type: 'brew', card: picked[0] }); return; }
      const open = { mage: 'mage', shaman: 'shaman', commander: 'give' }[job];
      mode = mode ? null : open; // 다시 누르면 취소
      suit = null;
      render();
    },
    again: () => { $('dialog').close(); start(state.players.length, state.players.map((p) => p.name)); },
    resume: () => { const s = store.get(SAVE_KEY); begin(s.state); log = s.log || []; elapsed = s.elapsed || 0; lastPlay = s.lastPlay || null; render(); },
  };

  const cardOf = (id) => [...state.players[state.turn].hand, ...E.scouted(state)].find((c) => c.id === id);

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.card) {
      const alone = state.phase === 'play' && [d.card, ...picked].some((id) => !E.usable(cardOf(id))); // 동료 카드는 능력용으로 한 장만 고름
      if (picked.includes(d.card)) picked = picked.filter((id) => id !== d.card);
      else picked = alone ? [d.card] : [...picked, d.card];
      if (state.phase === 'play' && (!picked.length || cardOf(picked[0]).kind === 'skill')) helpers = [];
      fresh = []; mode = null; suit = null;
      render();
    } else if (d.tab !== undefined) { viewer = Number(d.tab); resetPick(); render(); }
    else if (d.next !== undefined) act({ type: 'chooseNext', player: Number(d.next) });
    else if (d.give !== undefined) act({ type: 'give', card: picked[0], player: Number(d.give) });
    else if (d.assist) {
      const player = Number(d.player);
      const on = helpers.some((h) => h.card === d.assist);
      helpers = helpers.filter((h) => h.player !== player); // 한 사람이 한 장씩
      if (!on) helpers.push({ player, card: d.assist });
      render();
    } else if (d.suit && mode === 'shaman') act({ type: 'hex', suit: d.suit });
    else if (d.suit) { suit = suit === d.suit ? null : d.suit; render(); }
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
