/* 별빛 원정대 - 휴대폰(손패): 카드 고르기와 행동 버튼
 * view.viewer 한 사람의 손패만 그립니다. (3단계에서 각자의 휴대폰 화면) */
(function (root) {
  const E = root.SE_ENGINE;
  const { icon, monster } = root.SE_ART;
  const ABILITY = { mage: '속성', commander: '주기', scout: '보기' };

  function cardHtml(card, view, { picked, enabled, order }) {
    const suit = card.suit ? view.config.suits[card.suit] : null;
    const cls = ['card', card.kind === 'wild' ? 'wild' : `suit-${card.suit}`, card.kind, picked ? 'picked' : '', view.fresh.includes(card.id) ? 'fresh' : ''].join(' ');
    const kind = { ally: ' 동료', enemy: ' 포섭한 적' }[card.kind] || '';
    const label = suit ? `${suit.name} ${card.value}${kind}` : '만능 카드';
    const body = !suit ? icon('star')
      : `<b>${card.kind === 'ally' ? '+' : ''}${card.value}</b>${card.kind === 'enemy' ? monster(card.id.includes('general') ? 'general' : 'minion', card.suit) : icon(card.suit)}`;
    return `<button type="button" class="${cls}" data-card="${card.id}" aria-pressed="${picked}" aria-label="${label}" ${enabled ? '' : 'disabled'}>${body}${order ? `<em>${order}</em>` : ''}</button>`;
  }

  const chip = (name, text, cls, label) => `<span class="chip ${cls || ''}" role="img" aria-label="${label} ${text}">${icon(name)}${text}</span>`;

  function promptHtml(view, mine) {
    const { state, plan, picked, mode } = view;
    if (!mine) return '';
    const hand = state.players[state.turn].hand;
    const enemy = E.enemyOf(state);
    const bonus = E.defenseBonus(state, state.turn);
    if (state.phase === 'defend') {
      const need = E.attackOf(enemy);
      const got = E.sum(hand.filter((c) => picked.includes(c.id))) + bonus;
      return `${chip('claw', need, 'bad', '막아야 할 공격')}${chip('shield', got, got >= need ? 'good' : '', '고른 방어')}`;
    }
    if (state.phase === 'crisis') return `<p>${state.crisis === 'counter' ? `${chip('claw', E.attackOf(enemy), 'bad', '공격')} 막을 수 없어요!` : '낼 카드가 없어요!'}</p>`;
    if (state.phase === 'chooseNext') return '<p>다음은 누구?</p>';
    if (state.phase === 'scout') return '<p>뽑을 순서대로 누르세요</p>';
    if (mode === 'give') return '<p>누구에게 줄까요?</p>';
    if (mode === 'mage') {
      return `<div class="suits-pick">${E.SUITS.map((s) => `<button type="button" class="suit-${s}" data-suit="${s}" aria-pressed="${view.suit === s}" aria-label="${view.config.suits[s].name}">${icon(s)}</button>`).join('')}</div>`;
    }
    if (!plan) return '';
    if (plan.error) return '<p>함께 낼 수 없어요</p>';
    if (plan.wild) return '<p>면역을 풀고 다음 사람 정하기</p>';

    let out = chip('sword', plan.damage, '', '피해');
    if (plan.heal) out += chip('heal', Math.min(plan.heal, state.discard.length), '', '회복');
    if (plan.active.includes('wind')) out += chip('draw', plan.total, '', '뽑기');
    if (plan.outcome) return out + `<span class="chip ${plan.outcome === 'recruited' ? 'gold' : 'good'}">${plan.outcome === 'recruited' ? '포섭!' : '처치!'}</span>`;
    const atk = Math.max(0, E.attackOf(enemy) - (plan.active.includes('earth') ? plan.total : 0));
    const left = E.sum(hand.filter((c) => !picked.includes(c.id))) + bonus;
    return out + `<span class="versus">${chip('claw', atk, left < atk ? 'bad' : '', '반격')}${chip('shield', left, '', '남는 방어')}</span>`;
  }

  const people = (state, filter, attr) => `<div class="choices">${state.players.map((p, i) => (filter(i) ? { p, i } : null)).filter(Boolean)
    .map(({ p, i }) => `<button type="button" class="main" ${attr}="${i}">${p.job ? icon(p.job) : ''}${root.SE_ESC(p.name)}</button>`).join('')}</div>`;

  function actionsHtml(view, mine) {
    const { state, plan, picked, mode, suit } = view;
    const me = state.players[state.turn];
    if (!mine) return `<button type="button" class="main" data-do="follow">${root.SE_ESC(me.name)} 차례로</button>`;
    if (state.phase === 'chooseNext') return people(state, () => true, 'data-next');
    if (state.phase === 'crisis') return `<button type="button" class="main" data-do="revive">${icon('star')}부활</button>`;
    if (state.phase === 'scout') return '<button type="button" class="main" data-do="arrange">확인</button>';
    if (state.phase === 'defend') {
      const ok = E.sum(me.hand.filter((c) => picked.includes(c.id))) + E.defenseBonus(state, state.turn) >= E.attackOf(E.enemyOf(state));
      return `<button type="button" class="main" data-do="defend" ${ok ? '' : 'disabled'}>막기</button>`;
    }
    if (mode === 'give') return people(state, (i) => E.canReceive(state, i), 'data-give') + '<button type="button" class="side" data-do="ability">취소</button>';

    let ability = '';
    if (ABILITY[me.job]) {
      // 마법사는 낼 카드를, 지휘관은 줄 카드 1장을 먼저 고른다
      const ready = E.canUseAbility(state) && (me.job === 'scout' || (me.job === 'mage' ? plan && plan.damage !== undefined : picked.length === 1));
      ability = `<button type="button" class="ability ${suit ? `suit-${suit}` : ''}" data-do="ability" aria-pressed="${!!mode}" ${ready ? '' : 'disabled'} title="${view.config.jobs[me.job].text}">${icon(suit || me.job)}<small>${ABILITY[me.job]}</small></button>`;
    }
    return `${ability}<button type="button" class="main" data-do="play" ${plan && !plan.error ? '' : 'disabled'}>내기</button>
      <button type="button" class="side" data-do="pass" ${E.canPass(state) ? '' : 'disabled'}>패스</button>`;
  }

  function render(el, view) {
    const { state, viewer, picked } = view;
    const mine = viewer === state.turn && state.phase !== 'over';
    const scouting = mine && state.phase === 'scout';
    const canPick = mine && (['play', 'defend', 'scout'].includes(state.phase)) && view.mode !== 'give';
    const cards = scouting ? E.scouted(state) : state.players[viewer].hand;
    el.innerHTML = `
      <div class="tabs" role="group" aria-label="손패 볼 사람">
        ${state.players.map((p, i) => `<button type="button" data-tab="${i}" aria-pressed="${i === viewer}" class="${i === state.turn ? 'now' : ''}"
          aria-label="${root.SE_ESC(p.name)} ${p.job ? view.config.jobs[p.job].name : ''} ${p.hand.length}장">${p.job ? icon(p.job) : ''}<span>${root.SE_ESC(p.name)}</span><small>${p.hand.length}</small></button>`).join('')}
      </div>
      <div class="prompt" aria-live="polite">${promptHtml(view, mine)}</div>
      <div class="cards ${scouting ? 'scouting' : ''}" style="--n:${Math.max(4, state.rules.handLimit)}">
        ${cards.map((c) => cardHtml(c, view, { picked: mine && picked.includes(c.id), enabled: canPick, order: scouting && picked.includes(c.id) ? picked.indexOf(c.id) + 1 : 0 })).join('')}
      </div>
      <div class="actions">${actionsHtml(view, mine)}</div>`;
  }

  root.SE_HAND = { render };
})(globalThis);
