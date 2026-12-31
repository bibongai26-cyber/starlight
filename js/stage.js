/* 별빛 원정대 - 전장 그리기: 적, 원정 길, 더미, 방금 낸 카드
 * 모두가 보는 화면이라 손패 내용은 절대 그리지 않습니다.
 * view.big 이면 큰 화면 전용(사람 이름표와 안내 문구가 붙음) */
(function (root) {
  const E = root.SE_ENGINE;
  const S = root.SE_SYNC;
  const { icon, foe, camp, foeFlies, tokens, party } = root.SE_ART;

  // 원정 길: 산길의 이정표. 적과 쉼터(모닥불)가 차례대로 있고, 처치하면 지나온 길이 된다
  const SIZE = { wanderer: 4.5, invader: 5.5, ascendant: 6.5, fallen: 8.5, ruler: 13 };
  function route(state) {
    const spots = state.enemies.flatMap((e, i) => [{ e, i }, ...(e.rest ? [{ camp: true, i }] : [])]);
    const n = spots.length;
    const pt = (k) => [14 + (290 * k) / (n - 1), k === n - 1 ? 24 : 27 - 9 * Math.sin(k * 1.9 + 4)];
    const past = ({ e, camp: rest, i }) => (rest ? i < state.enemyIndex : !!e.outcome);
    let lines = ''; let marks = '';
    spots.forEach((s, k) => {
      const [x, y] = pt(k);
      if (k) { const [px, py] = pt(k - 1); lines += `<line x1="${px}" y1="${py}" x2="${k === n - 1 ? x - 15 : x}" y2="${y}" class="${past(spots[k - 1]) ? 'done' : ''}"/>`; }
      const here = s.i === state.enemyIndex && (s.camp ? state.phase === 'rest' : state.phase !== 'rest');
      const cls = past(s) ? (s.camp ? 'defeated' : s.e.outcome) : here ? 'now' : 'next';
      const r = s.camp ? 8 : SIZE[s.e.tier];
      const pic = s.camp ? 'revive' : s.e.tier === 'ruler' ? 'boss' : null;
      marks += pic
        ? `<g class="mark pic ${s.camp ? 'camp' : ''} ${cls}" transform="translate(${x - r} ${y - r}) scale(${(2 * r) / 512})">${root.SE_ICONS[pic]}</g>`
        : `<path class="mark ${cls}" d="M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z"/>`;
    });
    const beaten = state.enemies.filter((e) => e.outcome).length;
    return `<svg class="route" viewBox="0 0 324 52" role="img" aria-label="적 ${state.enemies.length}명 중 ${beaten}명 처치">${lines}${marks}</svg>`;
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

  const REST = { hand: 'draw', skill: 'lucky', token: 'revive' }; // 쉼터에서 고르는 것의 그림
  // 큰 화면: 원정대 이름표. 보태는 동료 카드는 이름표 위에 뜬다
  function plates(view) {
    const { state, offers, online } = view;
    return `<ul class="plates">${state.players.map((p, i) => {
      const offer = offers.find((o) => o.player === i);
      const ready = state.team && S.teamDone(state).includes(i);
      const pick = state.rest && state.rest.picks[i];
      return `<li class="${i === state.turn && !['over', 'rest'].includes(state.phase) ? 'now' : ''} ${online[i] ? '' : 'off'}">
        ${pick ? `<span class="offer"><span class="mini back">${icon(REST[pick])}</span></span>` : ''}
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
      team: `합체 ${state.team && state.team.block ? '방어' : '공격'}! 한 장씩 고르기`,
      defend: short ? `<span class="bad">아직 모자라다!${E.canTeam(state) ? ' 합체로 막아 볼까?' : ''}</span>` : needHelp ? '<span class="bad">동료의 도움이 필요하다!</span>' : state.back === null ? '반격이 온다!' : `${name}, 대신 막아라!`,
      taunt: '도발! 반격을 누가 받을까?',
      chooseNext: '다음은 누구?', scout: `${name} 정찰 중`,
      rest: '쉼터! 하나씩 고르기',
      crisis: `<span class="bad">${state.crisis === 'counter' ? `${name} 쓰러졌다!` : `${name}, 낼 카드가 없다!`}</span>`,
      over: state.result === 'win' ? '원정 성공' : '원정 실패',
    }[state.phase];
    return `<p class="banner" aria-live="polite">${text}</p>`;
  }

  // 장난꾸러기 푯말
  let shown = null; // 푯말은 새 적과 함께 처음 나타날 때만 움직인다
  function sign(view) {
    const { state, config } = view;
    const enemy = E.enemyOf(state);
    const p = config.pranks.list[enemy.prank];
    if (!p) return '';
    const fresh = shown !== enemy.id;
    shown = enemy.id;
    const lost = state.stolen;
    const text = lost ? `${root.SE_ESC(state.players[lost.player].name)}의 카드 1장을 훔쳤다!` : p.text;
    return `<aside class="sign ${fresh ? 'new' : ''}" aria-label="장난꾸러기">${icon(enemy.prank)}<div><b>${p.name}</b><p>${text}</p></div></aside>`;
  }

  // 적의 이름, 체력, 공격력, 상성
  function foeHtml(view, enemy) {
    const { state, config, plan } = view;
    const atk = E.counterOf(state); // 합체 방어로 막아 낸 만큼은 빼고
    const hp = Math.max(0, enemy.hp);
    const pct = (v) => `${(100 * Math.max(0, v)) / enemy.maxHp}%`;
    const planned = !!plan && plan.damage !== undefined;
    const after = planned ? Math.max(0, plan.hpAfter) : hp;
    const name = (s) => config.suits[s].name;
    const rel = (kind) => E.suitsOf(state).find((s) => E.affinity(state, s, enemy.suit) === kind);
    const [strong, weak] = [rel('strong'), rel('weak')];
    return `<div class="foe">
          <h2><span class="crest suit-${enemy.suit}" role="img" aria-label="${name(enemy.suit)} 속성">${icon(enemy.suit)}</span>${enemy.name}<small>${enemy.tierName}</small></h2>
          <div class="hp ${hp <= enemy.maxHp * 0.3 ? 'low' : ''}" role="img" aria-label="체력 ${hp}${planned ? `, 내면 ${after}` : ''}">
            <div class="hp-loss" style="width:${pct(hp)}"></div>
            <div class="hp-fill" style="width:${pct(after)}"></div>
            <strong>${icon('heart')}${hp}${planned ? `<i>▸</i>${after}` : ''}</strong>
          </div>
          <div class="facts">
            <span class="atk" role="img" aria-label="공격력 ${atk}">${icon('attack')}${atk}${state.blocked ? `<small>${E.attackOf(enemy)}</small>` : ''}</span>
            <span class="rel up" role="img" aria-label="${name(strong)}에 약함" title="${name(strong)}에 약함">▲<span class="dot suit-${strong}">${icon(strong)}</span></span>
            <span class="rel down" role="img" aria-label="${name(weak)}에 강함" title="${name(weak)}에 강함">▼<span class="dot suit-${weak}">${icon(weak)}</span></span>
          </div>
        </div>`;
  }
  // 쉼터: 고를 수 있는 것들
  const campHtml = ({ config }) => `<ul class="foe rest-menu">
          <li>${icon('draw')}<b>손패 가득 채우기</b></li>
          <li>${icon(REST.skill)}<b>무작위 스킬 카드 1장</b></li>
          <li>${icon('revive')}<b>부활 토큰 ${tokens(config.rest.token)}개</b></li>
        </ul>`;

  let sunAt = 0;
  function render(el, view) {
    const { state, last } = view;
    const enemy = E.enemyOf(state);
    const resting = state.phase === 'rest';

    el.dataset.suit = resting ? 'fire' : enemy.suit;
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
          <span class="${state.reviveTokens >= 1 ? 'token' : 'spent'}" role="img" aria-label="부활 토큰 ${state.reviveTokens}개">${icon('revive')}${tokens(state.reviveTokens)}</span>
          <span class="${state.teamTokens ? '' : 'spent'}" role="img" aria-label="합체 ${state.teamTokens}번">${icon('team')}${state.teamTokens}</span>
        </div>
        <div class="monster-wrap ${resting ? 'resting' : enemy.tier} ${!resting && foeFlies(enemy.foe) ? 'fly' : ''} ${won ? 'gone' : ''}" id="monster" style="--beat:${beat}ms"></div>
        ${resting ? '' : sign(view)}
        ${view.count ? `<p class="shout" aria-live="assertive">${view.count}</p>` : ''}
        ${party(state.players.length, ['team', 'rest'].includes(state.phase) ? -1 : state.turn, state.phase === 'crisis' && state.crisis === 'counter')}
        <div class="ledge"></div>
      </div>
      <div class="ground">
        ${view.big ? plates(view) : ''}
        ${resting ? campHtml(view) : foeHtml(view, enemy)}
        <div class="last">${lastPlay(last)}</div>
      </div>${view.pause || ''}`;
    el.querySelector('#monster').append(resting ? camp() : foe(enemy.art));
  }

  root.SE_STAGE = { render };
})(globalThis);
