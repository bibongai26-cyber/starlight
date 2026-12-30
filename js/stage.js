/* 별빛 원정대 - 큰 화면(전장): 적, 원정 길, 더미, 방금 낸 카드
 * 손패 내용은 절대 그리지 않습니다. (3단계에서 모두가 보는 화면) */
(function (root) {
  const E = root.SE_ENGINE;
  const { icon, monster, party } = root.SE_ART;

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
  function mini(card, suit) {
    if (card.kind === 'skill') return `<span class="mini skill">${icon(card.skill)}</span>`;
    const s = suit || card.suit;
    return `<span class="mini ${card.kind} suit-${s}">${card.kind === 'ally' ? icon('ally') : card.value}${icon(s)}</span>`;
  }
  function lastPlay(last) {
    if (!last) return '';
    if (last.pass) return '<span class="chip">패스</span>';
    const chip = (name, n) => (n ? `<span class="chip">${icon(name)}${n}</span>` : '');
    return last.cards.map((c) => mini(c, last.suit)).join('') + (last.assists || []).map((h) => mini(h.card)).join('')
      + chip('fx-water', last.heal) + chip('fx-wind', last.draw);
  }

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
    el.innerHTML = `
      <header class="bar">
        <button type="button" data-do="menu" aria-label="메뉴">${icon('menu')}</button>
        ${route(state)}
        <button type="button" data-do="undo" aria-label="되돌리기" ${view.canUndo ? '' : 'disabled'}>${icon('undo')}</button>
      </header>
      <div class="scene">
        <div class="piles">
          <span role="img" aria-label="뽑기 더미 ${state.deck.length}장">${icon('deck')}${state.deck.length}</span>
          <span role="img" aria-label="버린 더미 ${state.discard.length}장">${icon('discard')}${state.discard.length}</span>
          <span class="${state.reviveTokens ? 'token' : 'spent'}" role="img" aria-label="부활 토큰 ${state.reviveTokens}개">${icon('revive')}${state.reviveTokens}</span>
        </div>
        <div class="monster-wrap ${enemy.tier}" id="monster">${monster(enemy.tier, enemy.art)}</div>
        ${party(state.players.length, state.turn)}
        <div class="ledge"></div>
      </div>
      <div class="ground">
        <div class="foe">
          <h2><span class="crest suit-${enemy.suit}" role="img" aria-label="${name} 속성">${icon(enemy.suit)}</span>${enemy.name}</h2>
          <div class="hp" role="img" aria-label="체력 ${hp}${planned ? `, 내면 ${after}` : ''}">
            <div class="hp-loss" style="width:${pct(hp)}"></div>
            <div class="hp-fill" style="width:${pct(after)}"></div>
            <strong>${icon('heart')}${hp}${planned ? `<i>▸</i>${after}` : ''}</strong>
          </div>
          <div class="facts">
            <span class="atk" role="img" aria-label="공격력 ${atk}">${icon('attack')}${atk}</span>
            <span class="rel up" role="img" aria-label="${S[strong].name}에 약함" title="${S[strong].name}에 약함">▲<span class="dot suit-${strong}">${icon(strong)}</span></span>
            <span class="rel down" role="img" aria-label="${S[weak].name}에 강함" title="${S[weak].name}에 강함">▼<span class="dot suit-${weak}">${icon(weak)}</span></span>
            ${enemy.immune ? `<span class="rel" role="img" aria-label="${S[enemy.suit].effect} 안 통함" title="${S[enemy.suit].effect} 안 통함"><span class="dot suit-${enemy.suit}">${icon(`fx-${enemy.suit}`, 'no')}</span></span>` : ''}
          </div>
        </div>
        <div class="last">${lastPlay(last)}</div>
      </div>`;
  }

  // 피해 숫자 띄우기
  function hit(el, amount) {
    const wrap = el.querySelector('#monster');
    if (!wrap || !amount) return;
    const n = document.createElement('span');
    n.className = 'hit';
    n.textContent = `-${amount}`;
    wrap.append(n);
    wrap.classList.add('shake');
    setTimeout(() => { n.remove(); wrap.classList.remove('shake'); }, 900);
  }

  root.SE_STAGE = { render, hit };
})(globalThis);
