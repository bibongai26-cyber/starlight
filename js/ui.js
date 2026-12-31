/* 별빛 원정대 - 화면 공통 도구: 글자 처리, 저장, 창(규칙·직업·기록·결과), 기록 문장 */
(function (root) {
  const CONFIG = root.SE_CONFIG;
  const E = root.SE_ENGINE;
  const { icon } = root.SE_ART;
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

  // 무슨 일이 있었는지 한 줄로 (손패 내용은 말하지 않음)
  function cardName(c) {
    if (c.kind === 'skill') return CONFIG.skills[c.skill].name;
    if (c.kind === 'enemy') return `${c.name} ${c.value}`;
    const fx = c.effect ? CONFIG.effects[c.effect].name : '';
    return c.suit ? `${CONFIG.suits[c.suit].name} ${c.value}${fx ? `(${fx})` : ''}` : fx;
  }
  const helpText = (state, list) => list.map((h) => ` ${esc(state.players[h.player].name)}의 <b>${cardName(h.card)}</b> 지원!`).join('');
  function describe(state, e) {
    const name = (i) => esc(state.players[i].name);
    const who = e.player === undefined ? '' : esc(josa(state.players[e.player].name, '이', '가'));
    switch (e.type) {
      case 'play': return `${who} <b>${e.cards.map(cardName).join(' + ')}</b>${e.suit ? ` (${CONFIG.suits[e.suit].name} 속성으로)` : ''} 카드를 냈다.${helpText(state, e.assists)}`;
      case 'pass': return `${who} 패스했다.`;
      case 'give': return `${who} ${name(e.to)}에게 카드 1장을 줬다.`;
      case 'arrange': return `${who} 다음 카드를 미리 봤다.`;
      case 'hex': return `${who} 적의 속성을 바꿨다: <b>${CONFIG.suits[e.suit].name}</b>.`;
      case 'brew': return `${who} 카드 1장을 바꿨다.`;
      case 'gamble': return `${who} 손패를 모두 바꿨다.`;
      case 'heal': return e.count ? `버린 카드 ${e.count}장이 뽑기 더미로.` : '';
      case 'draw': return e.draws.length ? `카드 ${e.draws.length}장을 뽑았다.` : '';
      case 'weaken': return `약화! 적 공격력 ${e.attack}.`;
      case 'back': return e.cards.length ? `부메랑! ${e.cards.length}장이 손으로 돌아왔다.` : '';
      case 'combo': return '연격! 한 번 더.';
      case 'stop': return `${who} 그만 냈다.`;
      case 'taunt': return `도발! ${name(e.player)} 쪽으로 반격이 온다.`;
      case 'damage': return `피해 <b>${e.amount}</b>.`;
      case 'recruited': return `<b>${esc(e.enemy)}</b> 포섭!`;
      case 'defeated': return `<b>${esc(e.enemy)}</b> 처치!`;
      case 'enemy': return `다음 적은 <b>${esc(e.enemy)}</b>.`;
      case 'noCounter': return '적은 반격하지 못했다.';
      case 'counter': return `적의 반격 ${e.attack}!`;
      case 'defend': return `${who} ${e.cards.length ? `${e.cards.length}장으로` : '카드 없이'} ${e.broken ? '버텼지만 쓰러졌다.' : e.star ? '막았다. <b>별빛</b>이 공격을 모두 지웠다!' : '막았다.'}${helpText(state, e.assists)}`;
      case 'revive': return `${who} 부활해 ${e.count}장을 뽑았다.${e.draws.length ? ` ${[...new Set(e.draws.map((d) => d.player))].map(name).join(', ')}도 ${Math.max(...e.draws.map((d) => e.draws.filter((x) => x.player === d.player).length))}장씩.` : ''}${e.fromDiscard ? ` (버린 더미에서 ${e.fromDiscard}장)` : ''}`;
      case 'strike': return `<b>합체 공격!</b> ${e.picks.map((h) => `${name(h.player)} <b>${cardName(h.card)}</b>`).join(', ')}.`;
      case 'wall': return `<b>합체 방어!</b> ${e.picks.map((h) => `${name(h.player)} <b>${cardName(h.card)}</b>`).join(', ')}. ${e.amount}만큼 막았다.${e.left ? ` 남은 공격 ${e.left}.` : ''}`;
      case 'steal': return `간식 도둑이 ${name(e.player)}의 카드 1장을 훔쳤다!`;
      case 'shelter': return '쉼터에 도착했다.';
      case 'rest': return `쉼터에서 ${Object.entries(e.picks).map(([i, p]) => `${name(i)} <b>${p === 'hand' ? '손패 채우기' : p === 'token' ? '부활 토큰' : cardName(e.gifts.find((g) => g.player === Number(i)).card)}</b>`).join(', ')}.`;
      case 'over': return e.result === 'win' ? '원정 성공!' : '원정 실패.';
      default: return '';
    }
  }

  /** 엔진 결과를 기록 한 줄로 */
  function logLine(state, events) {
    const lines = events.map((e) => describe(state, e)).filter(Boolean);
    return { lines };
  }
  /** 전장에 보여 줄 "방금 낸 카드". 낸 것이 없으면 이전 값을 그대로 */
  function lastPlayOf(events, prev) {
    const find = (type) => events.find((e) => e.type === type);
    const play = find('play');
    if (play) return { cards: play.cards, suit: play.suit, assists: play.assists, heal: (find('heal') || {}).count, draw: ((find('draw') || {}).draws || []).length };
    const strike = find('strike');
    if (strike) return { cards: strike.picks.map((p) => p.card), team: true };
    if (find('wall')) return { cards: find('wall').picks.map((p) => p.card), team: true };
    return find('pass') ? { pass: true } : prev;
  }
  const openingLine = (state) => ({ lines: [`${esc(josa(state.players[state.turn].name, '이', '가'))} 먼저 시작한다.`] });

  // 합체와 쉼터: 고르고 거두는 일은 되돌리기에 남기지 않는다 (되돌리면 고르기 전으로)
  const quiet = (action, state) => ['join', 'cancel', 'strike'].includes(action.type) || (action.type === 'rest' && Object.keys(state.rest.picks).length > 0);
  /** 모두 고르면 "하나, 둘, 셋!"을 세고 한꺼번에 낸다. onStep 은 숫자가 바뀔 때마다 */
  function countdown(onStep, onStrike) {
    let timer = 0; let n = 0;
    const stop = () => { clearTimeout(timer); timer = 0; n = 0; };
    const step = () => {
      if (n === 3) { stop(); onStrike(); return; }
      n++; root.SE_SHOW.count(n); onStep();
      if (timer) timer = setTimeout(step, 900);
    };
    return {
      stop,
      watch(ready) { if (!ready) stop(); else if (!timer) timer = setTimeout(step, 600); },
      word: () => ['', '하나', '둘', '셋!'][n],
    };
  }

  // 동료들이 보탠 카드를 내기와 막기에 붙인다. 스킬 카드만 낼 때는 안 붙는다
  function addAssists(state, action, offers) {
    const { hand } = state.players[state.turn];
    const solo = action.type === 'play' && (action.cards || []).every((id) => { const c = hand.find((x) => x.id === id); return !c || E.isSkill(c); });
    if ((action.type === 'play' && !solo) || action.type === 'defend') action.assists = offers.map((o) => ({ player: o.player, card: o.card.id }));
  }
  /** 지금 막아도 되는지. 모자라면 false("아직 모자라다!").
   * 합체 방어 말고는 모두 힘을 모아도 못 막는 반격이면, 남은 힘이 있다고 한 번 알려 준 뒤(warned) 그대로 부딪혀 쓰러진다 */
  function canBlock(state, action, warned) {
    try {
      if (E.defensePlan(state, action.cards, action.assists).ok) return true;
      if (E.canDefend(state)) return false;
      const helped = (action.assists || []).map((a) => a.player);
      const spare = state.players[state.turn].hand.some((c) => E.usable(c) && c.value && !action.cards.includes(c.id))
        || E.assistOptions(state).some((h) => !helped.includes(h.player) && (h.card.suit || h.card.effect === 'weaken')) || E.canTeam(state);
      return warned || !spare;
    } catch { return true; } // 잘못 고른 카드는 엔진이 거절한다
  }

  /** 한 기기로 여러 손패를 볼 때: 합체에 낼 카드나 쉼터의 선택을 아직 안 고른 다음 사람 */
  const nextPicker = (state, from) => {
    const left = state.rest ? state.players.map((_, i) => i).filter((i) => !state.rest.picks[i]) : state.team.need.filter((i) => !state.team.cards[i]);
    return left.find((i) => i > from) ?? left[0] ?? state.turn;
  };

  // ---------- 창 ----------
  function openDialog(html, cls) {
    const d = $('dialog');
    d.className = `dialog ${cls || ''}`;
    d.innerHTML = html;
    if (!d.open) { d.showModal(); root.SE_SOUND.play('page'); }
    d.scrollTop = 0;
  }
  const closeDialog = () => { if ($('dialog').open) { $('dialog').close(); root.SE_SOUND.play('shut'); } };
  /** 정말 할지 물어보기. 그만두는 쪽이 큰 버튼 */
  const ask = (title, text, command, label) => openDialog(`<h2>${title}</h2><p>${text}</p>
      <button type="button" class="main" data-do="close">계속하기</button><button type="button" class="side" data-do="${command}">${label}</button>`);
  const closeButton = (text) => `<button type="button" class="main" data-do="close">${text || '닫기'}</button>`;

  const TALK = '내 카드의 숫자와 효과만 비밀. 나머지는 다 말해도 된다!';
  const jobRow = (p) => `<li>${icon(p.job)}<div><b>${esc(p.name)}</b> ${CONFIG.jobs[p.job].name}<p>${CONFIG.jobs[p.job].text}</p></div></li>`;
  function showJobs(players, starting) {
    openDialog(`<h2>${starting ? '우리 원정대' : '직업'}</h2><ul class="jobs">${players.map(jobRow).join('')}</ul>${starting ? `<p class="fine talk">${icon('talk')}${TALK}</p>` : ''}${closeButton(starting ? '출발!' : '닫기')}`);
  }
  function showLog(log) {
    openDialog(`<h2>기록</h2><ol class="log">${log.map((l) => `<li>${l.lines.join(' ')}</li>`).reverse().join('')}</ol>${closeButton()}`);
  }
  function resultHtml(state, elapsed) {
    return `<h2>${state.result === 'win' ? '원정 성공' : '원정 실패'}</h2>
      <dl class="result">
        <div><dt>시간</dt><dd>${Math.floor(elapsed / 60)}분</dd></div>
        <div><dt>차례</dt><dd>${state.stats.turns}</dd></div>
        <div><dt>포섭</dt><dd>${state.stats.recruited}</dd></div>
      </dl>`;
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
        ${row('defense', '막기', '적 공격력만큼 손패를 버린다. 동료 카드와 합체로 도울 수 있다. 모두 힘을 모아도 모자라면 쓰러진다')}
        ${row('heart', '포섭', '체력을 딱 0으로 만들면 그 적이 우리 카드가 된다')}
        ${row('revive', '부활', `쓰러지면 부활 토큰 1개로 일어나 손패를 새로 가득 뽑고, 다른 사람들도 ${CONFIG.reviveDraw}장씩 뽑는다. 처음에는 ${CONFIG.reviveTokens}개, 토큰이 없으면 진다`)}
      </ul>
      <h3>원정 길</h3>
      <p class="fine">적은 판마다 5~10명. ${Object.values(CONFIG.tiers).map((t) => t.name).join(' → ')} 순서로 나온다. 타락자는 초월자보다 센 중간보스이고, 7명 이상인 길에만 있다</p>
      <ul class="guide">
        ${row('revive', '쉼터', '중간보스 다음에 나온다. 각자 하나씩 고른다: 손패 가득 채우기, 무작위 스킬 카드 1장, 부활 토큰 반 개(둘이 골라야 1개)')}
      </ul>
      <h3>왁자지껄</h3>
      <ul class="guide">
        ${row('talk', '말하기', '내 카드의 숫자와 효과만 비밀. 속성, 카드 종류, 장수, 작전은 다 말해도 된다')}
        ${row('team', '합체', `공격과 방어를 합쳐 한 판에 ${CONFIG.teamTokens}번. 낼 차례나 막을 차례인 사람이 시작하면, 모두 속성 카드 1장씩 골라 “하나, 둘, 셋!”에 함께 낸다. 동료들의 숫자는 절반`)}
        ${row('damage', '합체 공격', '상성은 계산하고, 추가 효과와 직업 능력은 없다. 반격은 차례인 사람이 받는다')}
        ${row('defense', '합체 방어', '상성 없이 숫자만큼 반격을 줄인다. 남은 반격은 평소처럼 막는다')}
      </ul>
      <h3>장난꾸러기</h3>
      <p class="fine">적 ${CONFIG.pranks.count}명에게 숨어 있다. 그 적을 물리치면 사라진다. 말 규칙은 어겨도 벌칙이 없다. 웃고 넘어가기!</p>
      <ul class="guide">${Object.entries(CONFIG.pranks.list).map(([id, p]) => row(id, p.name, p.text)).join('')}</ul>
      <h3>상성</h3>${wheel()}
      <p class="fine">카드마다 배율을 먼저 곱하고, 그다음 모두 더한다. 소수점은 마지막에 올린다</p>
      <h3>카드</h3>
      <ul class="guide">
        ${row('fire', '일반', '속성과 숫자만 있는 카드', 'suit-fire')}
        ${row('heal', '특수', '일반 카드에 추가 효과가 하나 더. 가운데 그림이 효과', 'suit-fire')}
        ${row('ally', '동료', '다른 사람이 낼 때나 막을 때, 한 사람이 한 차례에 1장. 숫자 1~3, 또는 피해 없는 효과. 쓰기 전까지는 숫자인지 효과인지만 보인다', 'ally')}
        ${Object.entries(CONFIG.skills).map(([id, s]) => row(id, `스킬: ${s.name}`, s.text, 'skill')).join('')}
      </ul>
      <h3>추가 효과</h3>
      <ul class="guide">${Object.entries(CONFIG.effects).map(([id, e]) => row(id, e.name, e.text)).join('')}</ul>
      <p class="fine">효과 카드 1장마다 한 번씩 일어난다.</p>
      ${closeButton()}
      <p class="fine">아이콘: <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a> (CC BY 3.0). 효과음 일부: <a href="https://kenney.nl" target="_blank" rel="noopener">Kenney</a> 외 (CC0)</p>`);
  }

  // 게임 중에 화면이 꺼지지 않게 (지원하는 기기만)
  let lock = null;
  async function keepAwake() {
    try { if (navigator.wakeLock && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch { /* 지원 안 함 */ }
  }
  document.addEventListener('visibilitychange', () => { if (lock) keepAwake(); });

  // 전체화면: 지원하지 않는 기기(아이폰)에는 버튼이 없다
  root.SE_FULL = () => (document.fullscreenEnabled ? `<button type="button" class="fs" data-do="fullscreen" aria-label="전체화면">${icon('full')}${icon('unfull')}</button>` : '');
  function toggleFull() {
    const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    if (p) p.catch(() => {});
  }

  root.SE_ESC = esc;
  root.SE_UI = { $, esc, josa, store, quiet, countdown, nextPicker, logLine, lastPlayOf, openingLine, openDialog, closeDialog, closeButton, showJobs, showLog, showRules, resultHtml, keepAwake, addAssists, canBlock, ask, toggleFull };
})(globalThis);
