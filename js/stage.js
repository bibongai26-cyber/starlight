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

  function render(el, view) {
    const { state, config, plan, news } = view;
    const enemy = E.enemyOf(state);
    const atk = E.attackOf(enemy);
    const hp = Math.max(0, enemy.hp);
    const pct = (v) => `${(100 * Math.max(0, v)) / enemy.maxHp}%`;
    const after = plan && plan.damage !== undefined ? Math.max(0, plan.hpAfter) : hp;
    const suit = config.suits[enemy.suit];

    el.innerHTML = `
      <header class="bar">
        <h1>별빛 원정대</h1>
        <nav>
          <button type="button" data-do="rules">규칙</button>
          <button type="button" data-do="log">기록</button>
          <button type="button" data-do="undo" ${view.canUndo ? '' : 'disabled'}>되돌리기</button>
          <button type="button" data-do="menu">처음으로</button>
        </nav>
      </header>
      ${constellation(state)}
      <div class="field">
        <div class="monster-wrap" id="monster">${monster(enemy.tier, enemy.suit)}</div>
      </div>
      <div class="ground"><div class="foe">
        <div class="enemy-name"><h2>${enemy.name}</h2><span>${enemy.tierName}</span></div>
        <div class="hp" role="img" aria-label="체력 ${hp}, 최대 ${enemy.maxHp}">
          <div class="hp-loss" style="width:${pct(hp)}"></div>
          <div class="hp-fill" style="width:${pct(after)}"></div>
          <strong>체력 ${hp} / ${enemy.maxHp}</strong>
        </div>
        <div class="facts">
          <span class="fact atk">공격력 <b>${atk}</b>${enemy.shield ? `<s>${enemy.baseAtk}</s>` : ''}</span>
          <span class="fact ${enemy.immune ? `suit-${enemy.suit}` : 'off'}">${icon(enemy.suit)}${enemy.immune ? `${suit.name} 효과 안 통함` : '면역 풀림'}</span>
        </div>
      </div>
      <p class="news" aria-live="polite"><span>${news || ''}</span></p>
      <dl class="piles">
        <div><dt>뽑기</dt><dd>${state.deck.length}</dd></div>
        <div><dt>적 앞</dt><dd>${state.played.length}</dd></div>
        <div><dt>버림</dt><dd>${state.discard.length}</dd></div>
        <div class="${state.reviveTokens ? 'token' : 'spent'}"><dt>부활</dt><dd>${state.reviveTokens}</dd></div>
      </dl></div>`;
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
