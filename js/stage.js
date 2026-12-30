/* 별빛 원정대 - 큰 화면(전장): 적, 원정 길, 더미, 방금 일어난 일
 * 손패 내용은 절대 그리지 않습니다. (3단계에서 모두가 보는 화면) */
(function (root) {
  const E = root.SE_ENGINE;
  const { icon, monster } = root.SE_ART;

  // 원정 길: 적 하나가 별 하나. 처치하면 켜지고, 포섭하면 금별이 된다.
  const PATH = [[22, 50], [66, 26], [112, 46], [160, 20], [208, 42], [254, 18], [306, 32]];
  function constellation(state) {
    const n = state.enemies.length;
    const pt = (i) => PATH[i] || [22 + (284 * i) / Math.max(1, n - 1), i % 2 ? 22 : 46];
    let lines = '';
    let stars = '';
    state.enemies.forEach((e, i) => {
      const [x, y] = pt(i);
      if (i) {
        const [px, py] = pt(i - 1);
        lines += `<line x1="${px}" y1="${py}" x2="${x}" y2="${y}" class="${state.enemies[i - 1].outcome ? 'lit' : ''}"/>`;
      }
      const cls = e.outcome || (i === state.enemyIndex ? 'now' : 'next');
      const r = { minion: 0.7, general: 0.95, boss: 1.3 }[e.tier] || 0.8;
      stars += `<g class="star ${cls}" transform="translate(${x} ${y}) scale(${r})"><g transform="translate(-12 -12)">
        <path d="M12 2.5l2.8 6.3 6.7.6-5.1 4.5 1.5 6.6L12 17l-5.9 3.5 1.5-6.6-5.1-4.5 6.7-.6z"/></g></g>`;
    });
    const beaten = state.enemies.filter((e) => e.outcome).length;
    return `<svg class="path" viewBox="0 0 330 66" role="img" aria-label="적 ${n}명 중 ${beaten}명 처치">${lines}${stars}</svg>`;
  }

  // 방금 낸 카드: 작은 카드 그림으로만 보여 준다
  function lastPlay(last) {
    if (!last) return '';
    if (last.pass) return '<span class="chip">패스</span>';
    const cards = last.cards.map((c) => `<span class="mini ${c.suit ? `suit-${last.suit || c.suit}` : 'wild'}">${c.kind === 'wild' ? icon('star') : `${c.value}${icon(last.suit || c.suit)}`}</span>`).join('');
    const chip = (name, n) => (n ? `<span class="chip">${icon(name)}+${n}</span>` : '');
    return cards + chip('heal', last.heal) + chip('draw', last.draw);
  }

  function render(el, view) {
    const { state, config, plan, last } = view;
    const enemy = E.enemyOf(state);
    const atk = E.attackOf(enemy);
    const hp = Math.max(0, enemy.hp);
    const pct = (v) => `${(100 * Math.max(0, v)) / enemy.maxHp}%`;
    const planned = !!plan && plan.damage !== undefined;
    const after = planned ? Math.max(0, plan.hpAfter) : hp;
    const suit = config.suits[enemy.suit].name;

    el.innerHTML = `
      <header class="bar">
        <button type="button" data-do="menu" aria-label="메뉴">${icon('menu')}</button>
        ${constellation(state)}
        <button type="button" data-do="undo" aria-label="되돌리기" ${view.canUndo ? '' : 'disabled'}>${icon('undo')}</button>
      </header>
      <div class="field">
        <div class="monster-wrap" id="monster">${monster(enemy.tier, enemy.suit)}</div>
      </div>
      <div class="ground"><div class="foe">
        <h2>${enemy.name}</h2>
        <div class="hp" role="img" aria-label="체력 ${hp}${planned ? `, 내면 ${after}` : ''}">
          <div class="hp-loss" style="width:${pct(hp)}"></div>
          <div class="hp-fill" style="width:${pct(after)}"></div>
          <strong>${icon('heart')}${hp}${planned ? `<i>▸</i>${after}` : ''}</strong>
        </div>
        <div class="facts">
          <span class="atk" role="img" aria-label="공격력 ${atk}">${icon('claw')}${atk}</span>
          ${enemy.immune ? `<span class="immune suit-${enemy.suit}" role="img" aria-label="${suit} 효과 안 통함" title="${suit} 효과 안 통함">${icon(enemy.suit, 'no')}</span>` : ''}
        </div>
      </div>
      <div class="last">${lastPlay(last)}</div>
      <div class="piles">
        <span role="img" aria-label="뽑기 더미 ${state.deck.length}장">${icon('deck')}${state.deck.length}</span>
        <span role="img" aria-label="버린 더미 ${state.discard.length}장">${icon('discard')}${state.discard.length}</span>
        <span class="${state.reviveTokens ? 'token' : 'spent'}" role="img" aria-label="부활 토큰 ${state.reviveTokens}개">${icon('star')}${state.reviveTokens}</span>
      </div></div>`;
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
