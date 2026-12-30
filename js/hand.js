/* 별빛 원정대 - 휴대폰(손패): 카드 고르기와 행동 버튼
 * view.viewer 한 사람의 손패만 그립니다. (3단계에서 각자의 휴대폰 화면) */
(function (root) {
  const E = root.SE_ENGINE;
  const { icon } = root.SE_ART;
  // 직접 쓰는 능력의 버튼 글자
  const ABILITY = { mage: '변환', shaman: '저주', commander: '전달', scout: '정찰', alchemist: '교환', gambler: '도박' };
  const NEEDS_ONE = ['commander', 'alchemist']; // 카드 1장을 먼저 골라야 하는 능력
  const KIND = { normal: '일반', special: '특수', ally: '동료', enemy: '포섭한 적', skill: '스킬' };

  function cardHtml(card, view, { picked, enabled, order, suit }) {
    const { state, config } = view;
    const cls = ['card', card.kind, card.suit ? `suit-${card.suit}` : '', picked ? 'picked' : '', view.fresh.includes(card.id) ? 'fresh' : ''].join(' ');
    const s = suit || card.suit;
    const rel = s && E.affinity(state, s, E.enemyOf(state).suit);
    const mark = rel ? `<i class="${rel}">${rel === 'strong' ? '▲' : '▼'}</i>` : '';
    let body; let label;
    if (card.kind === 'skill') {
      label = `스킬 카드 ${config.skills[card.skill].name}. ${config.skills[card.skill].text}`;
      body = icon(card.skill);
    } else {
      const S = config.suits[card.suit];
      label = `${KIND[card.kind]} ${S.name} ${card.value}${E.hasEffect(card) ? `. ${S.effect}` : ''}${rel ? `. ${rel === 'strong' ? '유리' : '불리'}` : ''}`;
      const main = { normal: card.suit, special: `fx-${card.suit}`, ally: 'ally', enemy: card.tier === 'boss' ? 'boss' : `${card.tier}-${card.art}` }[card.kind];
      body = `<b>${card.kind === 'ally' ? '+' : ''}${card.value}</b>${icon(main)}${card.kind === 'normal' ? '' : `<span class="pip">${icon(card.suit)}</span>`}`;
    }
    return `<button type="button" class="${cls}" data-card="${card.id}" aria-pressed="${picked}" aria-label="${label}" ${enabled ? '' : 'disabled'}>${body}${mark}${order ? `<em>${order}</em>` : ''}</button>`;
  }

  const chip = (name, text, cls, label) => `<span class="chip ${cls || ''}" role="img" aria-label="${label} ${text}">${icon(name)}${text}</span>`;
  const suitPicker = (view, chosen, except) => `<div class="suits-pick">${E.suitsOf(view.state).filter((s) => s !== except)
    .map((s) => `<button type="button" class="suit-${s}" data-suit="${s}" aria-pressed="${chosen === s}" aria-label="${view.config.suits[s].name}">${icon(s)}</button>`).join('')}</div>`;

  function promptHtml(view, mine) {
    const { state, plan, picked, mode } = view;
    if (!mine) return '';
    const hand = state.players[state.turn].hand;
    const enemy = E.enemyOf(state);
    const bonus = E.defenseBonus(state, state.turn);
    if (state.phase === 'defend') {
      const need = E.counterOf(state);
      const got = E.sum(hand.filter((c) => picked.includes(c.id))) + bonus;
      return `${chip('attack', need, 'bad', '막아야 할 공격')}${chip('defense', got, got >= need ? 'good' : '', '고른 방어')}`;
    }
    if (state.phase === 'crisis') return `<p>${state.crisis === 'counter' ? `${chip('attack', E.counterOf(state), 'bad', '공격')} 막을 수 없다!` : '낼 카드가 없다!'}</p>`;
    if (state.phase === 'chooseNext') return '<p>다음은 누구?</p>';
    if (state.phase === 'scout') return '<p>뽑을 순서대로 누르기</p>';
    if (mode === 'give') return '<p>누구에게 줄까?</p>';
    if (mode === 'mage') return suitPicker(view, view.suit);
    if (mode === 'shaman') return suitPicker(view, null, enemy.suit);
    if (!plan) return '';
    if (plan.error) return picked.length > 1 ? '<p>함께 낼 수 없는 카드</p>' : '';
    if (plan.skill) return `<p>${view.config.skills[plan.skill].name}: 면역 풀고 다음 사람 정하기</p>`;

    let out = chip('damage', plan.damage, '', '피해');
    if (plan.heal) out += chip('fx-water', Math.min(plan.heal, state.discard.length), '', '회복');
    if (plan.active.includes('wind')) out += chip('fx-wind', plan.total, '', '뽑기');
    if (plan.outcome) return out + `<span class="chip seal ${plan.outcome}">${plan.outcome === 'recruited' ? '포섭' : '처치'}</span>`;
    const left = E.guardValue(hand.filter((c) => !picked.includes(c.id))) + bonus;
    return out + `<span class="versus">${chip('attack', plan.counter, left < plan.counter ? 'bad' : '', '반격')}${chip('defense', left, '', '남는 방어')}</span>`;
  }

  // 동료들이 보탤 수 있는 동료 카드 (3단계에서는 각자 자기 휴대폰에서 누릅니다)
  function assistHtml(view, mine) {
    const { state, helpers, plan, mode } = view;
    const options = mine && !mode ? E.assistOptions(state) : [];
    if (!options.length) return '<div class="assists"></div>'; // 자리를 남겨 화면이 출렁이지 않게
    const off = !plan || plan.damage === undefined;
    return `<div class="assists" role="group" aria-label="동료 카드 보태기">${icon('ally')}${options.map(({ player, card }) => {
      const on = helpers.some((h) => h.card === card.id);
      return `<button type="button" class="suit-${card.suit}" data-assist="${card.id}" data-player="${player}" aria-pressed="${on}" ${off ? 'disabled' : ''}
        aria-label="${root.SE_ESC(state.players[player].name)}의 ${view.config.suits[card.suit].name} 동료 카드">${icon(card.suit)}<span>${root.SE_ESC(state.players[player].name)}</span></button>`;
    }).join('')}</div>`;
  }

  const people = (state, filter, attr) => `<div class="choices">${state.players.map((p, i) => (filter(i) ? { p, i } : null)).filter(Boolean)
    .map(({ p, i }) => `<button type="button" class="main" ${attr}="${i}">${p.job ? icon(p.job) : ''}${root.SE_ESC(p.name)}</button>`).join('')}</div>`;

  function actionsHtml(view, mine) {
    const { state, plan, picked, mode, suit } = view;
    const me = state.players[state.turn];
    if (!mine) return `<button type="button" class="main" data-do="follow">${root.SE_ESC(me.name)} 차례로</button>`;
    if (state.phase === 'chooseNext') return people(state, () => true, 'data-next');
    if (state.phase === 'crisis') return `<button type="button" class="main" data-do="revive">${icon('revive')}부활</button>`;
    if (state.phase === 'scout') return '<button type="button" class="main" data-do="arrange">확인</button>';
    if (state.phase === 'defend') {
      const ok = E.sum(me.hand.filter((c) => picked.includes(c.id))) + E.defenseBonus(state, state.turn) >= E.counterOf(state);
      return `<button type="button" class="main" data-do="defend" ${ok ? '' : 'disabled'}>막기</button>`;
    }
    if (mode === 'give') return people(state, (i) => E.canReceive(state, i), 'data-give') + '<button type="button" class="side" data-do="ability">취소</button>';
    if (mode === 'shaman') return '<button type="button" class="side wide" data-do="ability">취소</button>';

    let ability = '';
    if (ABILITY[me.job]) {
      const chosen = me.job === 'mage' ? plan && plan.damage !== undefined : NEEDS_ONE.includes(me.job) ? picked.length === 1 : true;
      ability = `<button type="button" class="ability ${suit ? `suit-${suit}` : ''}" data-do="ability" aria-pressed="${!!mode}" ${E.canUseAbility(state) && chosen ? '' : 'disabled'} title="${view.config.jobs[me.job].text}">${icon(suit || me.job)}<small>${ABILITY[me.job]}</small></button>`;
    }
    return `${ability}<button type="button" class="main" data-do="play" ${plan && !plan.error ? '' : 'disabled'}>내기</button>
      <button type="button" class="side" data-do="pass" ${E.canPass(state) ? '' : 'disabled'}>패스</button>`;
  }

  function render(el, view) {
    const { state, viewer, picked, suit } = view;
    const mine = viewer === state.turn && state.phase !== 'over';
    const scouting = mine && state.phase === 'scout';
    const canPick = mine && ['play', 'defend', 'scout'].includes(state.phase) && !['give', 'shaman'].includes(view.mode);
    // 동료 카드는 자기 차례에 낼 수 없지만, 지휘관과 연금술사는 능력으로 고를 수 있다
    const allyOk = state.phase === 'play' && NEEDS_ONE.includes(state.players[state.turn].job) && E.canUseAbility(state);
    const cards = scouting ? E.scouted(state) : state.players[viewer].hand;
    el.innerHTML = `
      <div class="tabs" role="group" aria-label="손패 볼 사람">
        ${state.players.map((p, i) => `<button type="button" data-tab="${i}" aria-pressed="${i === viewer}" class="${i === state.turn ? 'now' : ''}"
          aria-label="${root.SE_ESC(p.name)} ${p.job ? view.config.jobs[p.job].name : ''} ${p.hand.length}장">${p.job ? icon(p.job) : ''}<span>${root.SE_ESC(p.name)}</span><small>${p.hand.length}</small></button>`).join('')}
      </div>
      <div class="prompt" aria-live="polite">${promptHtml(view, mine)}</div>
      <div class="cards" style="--n:${Math.max(4, state.rules.handLimit)}">
        ${cards.map((c) => {
          const on = mine && picked.includes(c.id);
          return cardHtml(c, view, {
            picked: on, enabled: canPick && (scouting || E.usable(c) || allyOk),
            order: scouting && on ? picked.indexOf(c.id) + 1 : 0, suit: on ? suit : null,
          });
        }).join('')}
      </div>
      ${assistHtml(view, mine)}
      <div class="actions">${actionsHtml(view, mine)}</div>`;
  }

  root.SE_HAND = { render };
})(globalThis);
