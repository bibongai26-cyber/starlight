/* 별빛 원정대 - 휴대폰(손패): 카드 고르기와 행동 버튼
 * view.viewer 한 사람의 손패만 그립니다. (3단계에서 각자의 휴대폰 화면) */
(function (root) {
  const E = root.SE_ENGINE;
  const { icon, monster } = root.SE_ART;

  function cardHtml(card, view, { picked, enabled }) {
    const suit = card.suit ? view.config.suits[card.suit] : null;
    const cls = ['card', card.kind === 'wild' ? 'wild' : `suit-${card.suit}`, card.kind, picked ? 'picked' : '', view.fresh.includes(card.id) ? 'fresh' : ''].join(' ');
    let label; let body;
    if (card.kind === 'wild') {
      label = '만능 카드. 면역을 풀고 다음 차례를 정해요';
      body = `<b>${icon('star')}</b><span>만능</span><small>면역 풀기</small>`;
    } else {
      const kind = card.kind === 'ally' ? '동료' : card.kind === 'enemy' ? '포섭' : suit.name;
      label = `${suit.name} ${card.value}${card.kind === 'ally' ? ' 동료' : card.kind === 'enemy' ? ` 포섭한 ${card.name}` : ''}. ${suit.effect}`;
      const enemyArt = card.kind === 'enemy' ? monster(card.id.includes('general') ? 'general' : 'minion', card.suit) : icon(card.suit);
      body = `<b>${card.value}</b>${enemyArt}<span>${kind}</span>`;
    }
    return `<button type="button" class="${cls}" data-card="${card.id}" aria-pressed="${picked}" aria-label="${label}" ${enabled ? '' : 'disabled'}>${body}</button>`;
  }

  function promptHtml(view, mine) {
    const { state, config, plan, picked, esc, josa } = view;
    const now = esc(state.players[state.turn].name);
    if (!mine) return `<p>${esc(state.players[view.viewer].name)}의 손패를 보고 있어요. 지금은 <b>${now}</b> 차례예요.</p>`;
    const hand = state.players[state.turn].hand;
    const enemy = E.enemyOf(state);

    if (state.phase === 'defend') {
      const need = E.attackOf(enemy);
      const got = E.sum(hand.filter((c) => picked.includes(c.id)));
      return `<p><b>반격 ${need}!</b> 합이 ${need} 이상이 되도록 버릴 카드를 고르세요.</p>
        <p class="sub">고른 방어 <b>${got}</b>${got >= need ? ', 막을 수 있어요' : `, ${need - got} 모자라요`}</p>`;
    }
    if (state.phase === 'crisis') {
      return state.crisis === 'counter'
        ? `<p><b>반격 ${E.attackOf(enemy)}을 막을 수 없어요!</b></p><p class="sub">부활 토큰을 쓰면 반격이 사라지고, 손패를 모두 버린 뒤 ${state.rules.handLimit}장을 새로 뽑아요.</p>`
        : `<p><b>낼 카드도 없고 패스도 할 수 없어요!</b></p><p class="sub">부활 토큰을 쓰면 ${state.rules.handLimit}장을 새로 뽑고 이어서 해요.</p>`;
    }
    if (state.phase === 'chooseNext') return `<p><b>다음 차례를 누구에게 줄까요?</b></p><p class="sub">서로 의논해서 정하세요. 자기 자신도 고를 수 있어요.</p>`;

    if (!plan) return `<p><b>${now}</b> 차례예요. ${hand.length ? '낼 카드를 고르세요.' : '손패가 없어요. 패스하세요.'}</p>`;
    if (plan.error) return `<p>${plan.error}</p>`;
    if (plan.wild) return `<p><b>면역을 풀고 반격을 건너뛰어요.</b></p><p class="sub">다음 차례도 정할 수 있어요.</p>`;

    const head = plan.outcome === 'recruited' ? `피해 ${plan.damage}, <b>딱 0! 포섭 성공</b>`
      : plan.outcome === 'defeated' ? `피해 ${plan.damage}, <b>처치!</b> (${-plan.hpAfter} 초과라 포섭은 안 돼요)`
      : `피해 <b>${plan.damage}</b>, 남는 체력 <b>${plan.hpAfter}</b>`;
    const bits = [];
    if (plan.active.includes('water')) bits.push(`회복 ${Math.min(plan.total, state.discard.length)}장`);
    if (plan.active.includes('wind')) bits.push(`뽑기 최대 ${plan.total}장`);
    if (plan.active.includes('earth') && !plan.outcome) bits.push(`공격력 ${plan.total} 감소`);
    for (const s of plan.blocked) bits.push(`${josa(config.suits[s].name, '은', '는')} 효과가 안 통해요`);
    if (!plan.outcome) {
      const atk = Math.max(0, E.attackOf(enemy) - (plan.active.includes('earth') ? plan.total : 0));
      const left = E.sum(hand.filter((c) => !picked.includes(c.id)));
      bits.push(atk ? `반격 ${atk}, 남는 방어 ${left}` : '반격 없음');
    }
    return `<p>${head}</p><p class="sub">${bits.join(' / ')}</p>`;
  }

  function actionsHtml(view, mine) {
    const { state, plan, picked, esc } = view;
    if (!mine) return `<button type="button" class="main" data-do="follow">${esc(state.players[state.turn].name)} 손패로 돌아가기</button>`;
    if (state.phase === 'chooseNext') {
      return `<div class="choices">${state.players.map((p, i) => `<button type="button" class="main" data-next="${i}">${esc(p.name)}<small>${p.hand.length}장</small></button>`).join('')}</div>`;
    }
    if (state.phase === 'crisis') return '<button type="button" class="main" data-do="revive">부활 토큰 쓰기</button>';
    if (state.phase === 'defend') {
      const hand = state.players[state.turn].hand;
      const ok = E.sum(hand.filter((c) => picked.includes(c.id))) >= E.attackOf(E.enemyOf(state));
      return `<button type="button" class="main" data-do="defend" ${ok ? '' : 'disabled'}>막기</button>`;
    }
    return `<button type="button" class="main" data-do="play" ${plan && !plan.error ? '' : 'disabled'}>카드 내기</button>
      <button type="button" class="side" data-do="pass" ${E.canPass(state) ? '' : 'disabled title="다른 모두가 패스해서 이번에는 패스할 수 없어요"'}>패스</button>`;
  }

  function render(el, view) {
    const { state, viewer, picked, esc } = view;
    const mine = viewer === state.turn && state.phase !== 'over';
    const canPick = mine && (state.phase === 'play' || state.phase === 'defend');
    const hand = state.players[viewer].hand;
    el.innerHTML = `
      <div class="tabs" role="group" aria-label="손패 볼 사람">
        ${state.players.map((p, i) => `<button type="button" data-tab="${i}" aria-pressed="${i === viewer}" class="${i === state.turn ? 'now' : ''}">
          <span>${esc(p.name)}</span><small>${p.hand.length}장</small></button>`).join('')}
      </div>
      <div class="prompt" aria-live="polite">${promptHtml(view, mine)}</div>
      <div class="cards" style="--n:${Math.max(4, state.rules.handLimit)}">
        ${hand.map((c) => cardHtml(c, view, { picked: mine && picked.includes(c.id), enabled: canPick })).join('') || '<p class="empty">손패가 비었어요.</p>'}
      </div>
      <div class="actions">${actionsHtml(view, mine)}</div>`;
  }

  root.SE_HAND = { render };
})(globalThis);
