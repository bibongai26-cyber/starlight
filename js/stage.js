/* 별빛 원정대 - 전장 그리기: 적, 원정 길, 더미, 방금 낸 카드
 * 모두가 보는 화면이라 손패 내용은 절대 그리지 않습니다.
 * view.big 이면 큰 화면 전용(사람 이름표와 안내 문구가 붙음) */
(function (root) {
  const E = root.SE_ENGINE;
  const S = root.SE_SYNC;
  const { icon, foe, foeFlies, party } = root.SE_ART;

  // 원정 길: 산길의 이정표. 처치하면 지나온 길이 되고, 포섭하면 깃발 색이 바뀐다
  const PATH = [[14, 40], [60, 27], [106, 38], [152, 20], [198, 32], [244, 16], [304, 24]];
  function route(state) {
    const n = state.enemies.length;
    const pt = (i) => (n === PATH.length ? PATH[i] : [14 + (290 * i) / Math.max(1, n - 1), i % 2 ? 22 : 36]);
    let lines = ''; let marks = '';
    state.enemies.forEach((e, i) => {
      const [x, y] = pt(i);
      if (i) { const [px, py] = pt(i - 1); lines += `<line x1="${px}" y1="${py}" x2="${e.tier === 'boss' ? x - 15 : x}" y2="${y}" class="${state.enemies[i - 1].outcome ? 'done' : ''}"/>`; }
      const cls = e.outcome || (i === state.enemyIndex ? 'now' : 'next');
      const r = { minion: 5, general: 7, boss: 13 }[e.tier] || 5;
      marks += e.tier === 'boss'
        ? `<g class="mark boss ${cls}" transform="translate(${x - r} ${y - r}) scale(${(2 * r) / 512})">${root.SE_ICONS.boss}</g>`
        : `<path class="mark ${cls}" d="M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z"/>`;
    });
    const beaten = state.enemies.filter((e) => e.outcome).length;
    return `<svg class="route" viewBox="0 0 324 52" role="img" aria-label="적 ${n}명 중 ${beaten}명 처치">${lines}${marks}</svg>`;
  }

  // 방금 낸 카드: 작은 카드 그림으로만 보여 준다
  const hidden = { number: '숫자', effect: '효과' }; // 보태는 중인 동료 카드는 종류만
  function mini(card, suit) {
    if (card.kind === 'skill') return `<span class="mini skill">${icon(card.skill)}</span>`;
    if (card.kind === 'ally') return `<span class="mini ally ${card.suit ? `suit-${card.suit}` : ''}">${card.suit ? card.value : ''}${icon(card.effect || card.suit)}</span>`;
    const s = suit || card.suit;
    return `<span class="mini ${card.kind} suit-${s}">${card.value}${icon(s)}</span>`;
  }
  function lastPlay(last) {
    if (!last) return '';
    if (last.pass) return '<span class="chip">패스</span>';
    const chip = (name, n) => (n ? `<span class="chip">${icon(name)}${n}</span>` : '');
    return (last.team ? icon('team') : '') + last.cards.map((c) => mini(c, last.suit)).join('') + (last.assists || []).map((h) => mini(h.card)).join('')
      + chip('heal', last.heal) + chip('draw', last.draw);
  }

  // 큰 화면: 원정대 이름표. 보태는 동료 카드는 이름표 위에 뜬다
  function plates(view) {
    const { state, offers, online } = view;
    return `<ul class="plates">${state.players.map((p, i) => {
      const offer = offers.find((o) => o.player === i);
      const ready = state.team && S.teamDone(state).includes(i);
      return `<li class="${i === state.turn && state.phase !== 'over' ? 'now' : ''} ${online[i] ? '' : 'off'}">
        ${ready ? `<span class="offer"><span class="mini back">${icon('team')}</span></span>` : ''}
        ${offer ? `<span class="offer"><span class="mini back">${hidden[offer.type]}</span></span>` : ''}${icon(p.job)}<b>${root.SE_ESC(p.name)}</b><small>${online[i] ? `${icon('deck')}${p.hand.length}` : '연결 끊김'}</small></li>`;
    }).join('')}</ul>`;
  }
  // 큰 화면: 지금 무엇을 기다리는지
  function banner(view) {
    const { state, needHelp, short } = view;
    const name = root.SE_ESC(state.players[state.turn].name);
    const text = {
      play: state.combo ? `${name}의 연격! 한 번 더` : `${name}의 차례`,
      team: '합체 공격! 한 장씩 고르기',
      defend: short ? '<span class="bad">아직 모자라다!</span>' : needHelp ? '<span class="bad">동료의 도움이 필요하다!</span>' : state.back === null ? '반격이 온다!' : `${name}, 대신 막아라!`,
      taunt: '도발! 반격을 누가 받을까?',
      chooseNext: '다음은 누구?', scout: `${name} 정찰 중`,
      crisis: '<span class="bad">막을 수 없다!</span>',
      over: state.result === 'win' ? '원정 성공' : '원정 실패',
    }[state.phase];
    return `<p class="banner" aria-live="polite">${text}</p>`;
  }

  // 장난꾸러기 푯말: 규칙과 "들켰다!" 버튼
  let shown = null; // 푯말은 새 적과 함께 처음 나타날 때만 움직인다
  function sign(view) {
    const { state, config } = view;
    const enemy = E.enemyOf(state);
    const p = config.pranks.list[enemy.prank];
    if (!p) return '';
    const fresh = shown !== enemy;
    shown = enemy;
    const lost = state.stolen;
    const text = lost ? `${root.SE_ESC(state.players[lost.player].name)}의 카드 1장을 훔쳤다!` : p.text;
    return `<aside class="sign ${fresh ? 'new' : ''}" aria-label="장난꾸러기">${icon(enemy.prank)}<div><b>${p.name}</b><p>${text}</p></div>${p.talk
      ? `<button type="button" data-do="caught" ${E.canCatch(state) ? '' : 'disabled'}>들켰다! <span>${icon('attack')}+1</span></button>` : ''}</aside>`;
  }

  let sunAt = 0;
  function render(el, view) {
    const { state, config, plan, last } = view;
    const enemy = E.enemyOf(state);
    const atk = E.attackOf(enemy);
    const hp = Math.max(0, enemy.hp);
    const pct = (v) => `${(100 * Math.max(0, v)) / enemy.maxHp}%`;
    const planned = !!plan && plan.damage !== undefined;
    const after = planned ? Math.max(0, plan.hpAfter) : hp;
    const S = config.suits;
    const name = S[enemy.suit].name;
    const strong = E.suitsOf(state).find((s) => E.affinity(state, s, enemy.suit) === 'strong');
    const weak = E.suitsOf(state).find((s) => E.affinity(state, s, enemy.suit) === 'weak');

    el.dataset.suit = enemy.suit;
    el.dataset.phase = state.phase;
    const beat = -Math.round(performance.now() % 60000); // 다시 그려도 숨쉬는 움직임이 이어지게
    const won = state.result === 'win';
    if (!won) sunAt = 0; else if (!sunAt) sunAt = performance.now(); // 해돋이는 다시 그려도 처음부터 되풀이하지 않는다
    el.classList.toggle('big', !!view.big);
    el.innerHTML = `
      <header class="bar">
        <button type="button" data-do="menu" aria-label="메뉴">${icon('menu')}</button>
        ${route(state)}
        <button type="button" data-do="undo" aria-label="되돌리기" ${view.canUndo ? '' : 'disabled'}>${icon('undo')}</button>
        ${root.SE_SPEAKER()}
        ${root.SE_FULL()}
      </header>
      <div class="scene">
        ${won ? `<div class="sunrise" style="animation-delay:${Math.round(sunAt - performance.now())}ms"></div>` : ''}<div class="mist" style="animation-delay:${beat}ms"></div>
        ${view.big ? banner(view) : ''}
        <div class="piles">
          <span role="img" aria-label="뽑기 더미 ${state.deck.length}장">${icon('deck')}${state.deck.length}</span>
          <span role="img" aria-label="버린 더미 ${state.discard.length}장">${icon('discard')}${state.discard.length}</span>
          <span class="${state.reviveTokens ? 'token' : 'spent'}" role="img" aria-label="부활 토큰 ${state.reviveTokens}개">${icon('revive')}${state.reviveTokens}</span>
          <span class="${state.teamTokens ? '' : 'spent'}" role="img" aria-label="합체 공격 ${state.teamTokens}번">${icon('team')}${state.teamTokens}</span>
        </div>
        <div class="monster-wrap ${enemy.tier} ${foeFlies(enemy.tier, enemy.art) ? 'fly' : ''} ${won ? 'gone' : ''}" id="monster" style="--beat:${beat}ms"></div>
        ${sign(view)}
        ${view.count ? `<p class="shout" aria-live="assertive">${view.count}</p>` : ''}
        ${party(state.players.length, state.phase === 'team' ? -1 : state.turn)}
        <div class="ledge"></div>
      </div>
      <div class="ground">
        ${view.big ? plates(view) : ''}
        <div class="foe">
          <h2><span class="crest suit-${enemy.suit}" role="img" aria-label="${name} 속성">${icon(enemy.suit)}</span>${enemy.name}</h2>
          <div class="hp ${hp <= enemy.maxHp * 0.3 ? 'low' : ''}" role="img" aria-label="체력 ${hp}${planned ? `, 내면 ${after}` : ''}">
            <div class="hp-loss" style="width:${pct(hp)}"></div>
            <div class="hp-fill" style="width:${pct(after)}"></div>
            <strong>${icon('heart')}${hp}${planned ? `<i>▸</i>${after}` : ''}</strong>
          </div>
          <div class="facts">
            <span class="atk" role="img" aria-label="공격력 ${atk}">${icon('attack')}${atk}</span>
            <span class="rel up" role="img" aria-label="${S[strong].name}에 약함" title="${S[strong].name}에 약함">▲<span class="dot suit-${strong}">${icon(strong)}</span></span>
            <span class="rel down" role="img" aria-label="${S[weak].name}에 강함" title="${S[weak].name}에 강함">▼<span class="dot suit-${weak}">${icon(weak)}</span></span>
          </div>
        </div>
        <div class="last">${lastPlay(last)}</div>
      </div>${view.pause || ''}`;
    el.querySelector('#monster').append(foe(enemy.tier, enemy.art));
  }

  root.SE_STAGE = { render };
})(globalThis);
