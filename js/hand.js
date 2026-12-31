/* 별빛 원정대 - 손패 그리기
 * view.viewer 한 사람의 손패만 그립니다.
 * view.online 이면 각자의 기기 화면(내 정보 + 큰 카드), 아니면 한 기기에서 번갈아 보는 화면입니다.
 * view.all 은 테스트 플레이: 각자의 기기 화면에서 모든 자리를 번갈아 봅니다. */
(function (root) {
  const E = root.SE_ENGINE;
  const S = root.SE_SYNC;
  const { icon, thumb, tokens } = root.SE_ART;
  // 직접 쓰는 능력의 버튼 글자
  const ABILITY = { mage: '변환', shaman: '저주', commander: '전달', scout: '정찰', alchemist: '교환', gambler: '도박' };
  const NEEDS_ONE = ['commander', 'alchemist']; // 카드 1장을 먼저 골라야 하는 능력
  const KINDS = { number: '숫자', effect: '효과' };
  const KIND = { normal: '일반', special: '특수', ally: '동료', enemy: '일반', skill: '스킬' };

  function cardHtml(card, view, { picked, enabled, order, suit, rainbow }) {
    const { state, config } = view;
    const nth = view.fresh.indexOf(card.id); // 새로 뽑은 카드는 차례로 하나씩
    const cls = ['card', card.kind, card.suit ? `suit-${card.suit}` : '', picked ? 'picked' : '', nth >= 0 ? 'fresh' : ''].join(' ');
    const s = suit || card.suit;
    const rel = s && state && state.phase !== 'rest' && !(state.team && state.team.block) && (rainbow ? 'strong' : E.affinity(state, s, E.enemyOf(state).suit));
    const mark = rel ? `<i class="${rel}">${rel === 'strong' ? '▲' : '▼'}</i>` : '';
    let body; let label;
    if (card.kind === 'skill') {
      label = `스킬 카드 ${config.skills[card.skill].name}. ${config.skills[card.skill].text}`;
      body = icon(card.skill);
    } else {
      const S = card.suit ? config.suits[card.suit].name : '';
      const fx = card.effect ? config.effects[card.effect] : null;
      label = `${KIND[card.kind]} ${S} ${card.value || ''}${fx ? `. ${fx.name}` : ''}${rel ? `. ${rel === 'strong' ? '유리' : '불리'}` : ''}`;
      // 일반과 특수는 같은 모양이고, 가운데의 추가 효과 그림만 다르다 (일반은 비어 있고, 포섭한 적은 그 적). 아래 동그라미는 속성, 동료는 악수
      const main = card.kind === 'enemy' ? thumb(card.art) : card.kind === 'normal' ? '' : icon(card.effect || card.suit);
      const pip = card.kind === 'ally' ? 'ally' : card.suit;
      body = `${card.value ? `<b>${card.value}</b>` : ''}${main}<span class="pip">${icon(pip)}</span>`;
    }
    return `<button type="button" class="${cls}" ${nth > 0 ? `style="animation-delay:${nth * 80}ms"` : ''} data-card="${card.id}" aria-pressed="${picked}" aria-label="${label}" ${enabled ? '' : 'disabled'}>${body}${mark}${order ? `<em>${order}</em>` : ''}</button>`;
  }

  /** 날아다니는 카드의 앞면 (show.js) */
  const face = (card) => cardHtml(card, { state: null, config: root.SE_CONFIG, fresh: [] }, { enabled: true });

  const chip = (name, text, cls, label) => `<span class="chip ${cls || ''}" role="img" aria-label="${label} ${text}">${icon(name)}${text}</span>`;
  const suitPicker = (view, chosen, except) => `<div class="suits-pick">${E.suitsOf(view.state).filter((s) => s !== except)
    .map((s) => `<button type="button" class="suit-${s}" data-suit="${s}" aria-pressed="${chosen === s}" aria-label="${view.config.suits[s].name}">${icon(s)}</button>`).join('')}</div>`;

  const effectChips = (p, state) => (p.heal ? chip('heal', Math.min(p.heal, state.discard.length), '', '회복') : '')
    + (p.times.draw ? chip('draw', `모두 +${p.times.draw * state.rules.draw}`, '', '뽑기') : '');

  // 다른 사람 차례에 내 기기에 보이는 말
  function waitingHtml(view) {
    const { state, viewer, offers } = view;
    if (state.phase === 'taunt') return `<p>${icon('taunt')} ${root.SE_ESC(state.players[state.turn].name)}의 도발! 고르는 중</p>`;
    if (state.phase === 'over') return `<p>${state.result === 'win' ? '원정 성공!' : '원정 실패'}</p>`;
    if (state.phase === 'crisis') return `<p class="bad">${root.SE_ESC(state.players[state.turn].name)} 쓰러졌다!</p>`;
    if (offers.some((o) => o.player === viewer)) return `<p>${icon('ally')} 보태는 중</p>`;
    const canHelp = state.players[viewer].hand.some((c) => E.assistCard(state, c)) && !state.assisted.includes(viewer);
    if (view.needHelp && canHelp) return `<p class="bad">${icon('ally')} 막을 힘이 모자라다! 도와주자</p>`;
    return `<p>${root.SE_ESC(state.players[state.turn].name)} 차례</p>`;
  }

  function promptHtml(view, mine) {
    const { state, plan, picked, mode } = view;
    if (view.paused && view.paused.length) return `<p class="bad">잠깐 멈춤! ${view.paused.map(root.SE_ESC).join(', ')} 기다리는 중</p>`;
    if (state.show) return `<p class="look">${icon('scout')} 큰 화면을 보자!</p>`;
    if (view.count) return `<p class="count-word">${view.count}</p>`;
    if (state.phase === 'team') {
      if (!state.team.need.includes(view.viewer)) return `<p>${icon('team')} 낼 카드가 없다. 응원하자!</p>`;
      return state.team.cards[view.viewer] ? `<p>${icon('team')} 모두 고르기를 기다리는 중</p>` : `<p class="good">${icon('team')} 합체 ${state.team.block ? '방어' : '공격'}! 한 장 고르기</p>`;
    }
    if (state.phase === 'rest') return state.rest.picks[view.viewer] ? `<p>${icon('revive')} 모두 고르기를 기다리는 중</p>` : `<p class="good">${icon('revive')} 쉼터! 하나 고르기</p>`;
    if (!mine) return waitingHtml(view);
    const hand = state.players[state.turn].hand;
    const enemy = E.enemyOf(state);
    // 동료가 보탠 카드는 숫자인지 효과인지만 안다. 그래서 내 카드만으로 계산하고 물음표를 붙인다
    const plus = view.offers.some((o) => o.type === 'number') ? '+?' : '';
    const minus = view.offers.some((o) => o.type === 'effect') ? '-?' : '';
    if (state.phase === 'defend') {
      const d = view.defense;
      if (d.star) return `${chip('attack', 0, 'good', '막아야 할 공격')}<span class="chip good">${icon('wild')}모두 막기</span>`;
      return `<span class="versus solo">${chip('attack', d.counter + minus, d.ok ? '' : 'bad', '막아야 할 공격')}${chip('defense', d.got + plus, d.ok ? 'good' : '', '방어')}</span>${view.short ? `<p class="bad">${hand.some(E.isStar) ? '별빛이 있다!' : '아직 모자라다!'}</p>` : ''}`;
    }
    if (state.phase === 'crisis') return `<p class="bad">${state.crisis === 'counter' ? '쓰러졌다!' : '낼 카드가 없다!'}</p>`;
    if (state.phase === 'taunt') return `<p>${icon('taunt')} 반격을 누가 받을까?</p>`;
    if (state.phase === 'scout') return '<p>뽑을 순서대로 누르기</p>';
    if (mode === 'give') return '<p>누구에게 줄까?</p>';
    if (mode === 'mage') return suitPicker(view, view.suit);
    if (mode === 'shaman') return suitPicker(view, null, enemy.suit);
    if (!plan) return state.combo ? `<p class="good">${icon('combo')} 연격! 한 번 더</p>` : '<p class="good">내 차례!</p>';
    if (plan.error) return picked.length > 1 ? '<p>함께 낼 수 없는 카드</p>' : hand.some((c) => c.id === picked[0] && E.isSkill(c)) ? '<p>다른 카드와 함께 내기</p>' : '';
    const star = plan.skill === 'wild' ? `<span class="chip">${icon('wild')}반격 없음</span>` : '';
    const back = plan.skill === 'boomerang'; // 낸 카드가 돌아와 막을 때도 쓸 수 있다
    if (plan.damage === undefined) return star;

    let out = chip('damage', plan.damage + plus, '', '피해');
    out += effectChips(plan, state);
    if (plan.outcome === 'defeated' || (plan.outcome && !plus)) return out + `<span class="chip seal ${plan.outcome}">${plan.outcome === 'recruited' ? '포섭' : '처치'}</span>`;
    if (star) return out + star;
    if (plan.active.includes('combo')) return out + `<span class="chip">${icon('combo')}한 번 더</span>`;
    const left = E.guardValue(hand.filter((c) => !picked.includes(c.id) || back)) + E.defenseBonus(state, state.turn);
    return out + `<span class="versus">${chip('attack', plan.counter + minus, left < plan.counter ? 'bad' : '', '반격')}${chip('defense', left, '', '남는 방어')}</span>`;
  }

  // 카드 아래 줄: 동료들이 보탠 카드. 숫자 카드인지 효과 카드인지만 보인다. 비어 있으면 도둑맞은 카드
  const small = (card) => `${card.value ? `<b>${card.value}</b>` : ''}${icon(card.effect || card.skill || card.suit)}`;
  function assistHtml(view, mine) {
    const { state, viewer } = view;
    const list = mine ? view.offers : [];
    const lost = state.stolen;
    if (!list.length && lost && lost.player === viewer && lost.card) {
      return `<div class="assists">${icon('thief')}<span class="${lost.card.suit ? `suit-${lost.card.suit}` : 'aid'}">${small(lost.card)}</span><p>훔쳐 갔다!</p></div>`;
    }
    return `<div class="assists">${list.length ? icon('ally') : ''}${list.map(({ player, type }) => `<span class="aid"><b>${KINDS[type]}</b><span>${root.SE_ESC(state.players[player].name)}</span></span>`).join('')}</div>`;
  }

  // 고른 카드의 추가 효과와 스킬: 이름과 짧은 설명. 자리는 늘 비워 두어 카드가 움직이지 않는다
  // 막을 때는 버린 내 카드의 추가 효과가 일어나지 않으므로 별빛만 알려 준다
  function aboutHtml(view, mine, ids) {
    const { state, config, viewer } = view;
    const guard = state.phase === 'defend';
    const cards = ['play', 'defend'].includes(state.phase) && !state.show ? state.players[viewer].hand.filter((c) => ids.includes(c.id) && (!mine || !guard || E.isStar(c))) : [];
    const list = [...new Set(cards.map((c) => c.skill || c.effect).filter(Boolean))].map((id) => [id, config.skills[id] || config.effects[id]]);
    return `<div class="about ${list.length > 2 ? 'many' : ''}" aria-live="polite">${list.map(([id, x]) => `<p>${icon(id)}<b>${x.name}</b> ${(guard && x.guard) || x.tip}</p>`).join('')}</div>`;
  }

  const people = (state, filter, attr) => `<div class="choices">${state.players.map((p, i) => (filter(i) ? { p, i } : null)).filter(Boolean)
    .map(({ p, i }) => `<button type="button" class="main" ${attr}="${i}">${p.job ? icon(p.job) : ''}${root.SE_ESC(p.name)}</button>`).join('')}</div>`;

  // 쉼터에서 고르기. 아래 숫자는 그것을 고른 사람 수
  function restHtml({ state, viewer }) {
    const { picks } = state.rest;
    const room = state.rules.handLimit - state.players[viewer].hand.length;
    const option = (id, pic, text, off) => {
      const n = Object.values(picks).filter((x) => x === id).length;
      return `<button type="button" class="rest-pick" data-rest="${id}" aria-pressed="${picks[viewer] === id}" ${off ? 'disabled' : ''}>${icon(pic)}<b>${text}</b><small>${n ? `${n}명` : ''}</small></button>`;
    };
    return option('hand', 'draw', room > 0 ? `손패 +${room}` : '손패 가득', room <= 0)
      + option('skill', 'lucky', '무작위 스킬')
      + option('token', 'revive', `부활 ${tokens(state.rules.restToken)}개`);
  }

  function actionsHtml(view, mine) {
    const { state, plan, picked, mode, suit } = view;
    const me = state.players[state.turn];
    if (view.paused && view.paused.length) return '';
    if (view.online && state.phase === 'over') return '<button type="button" class="main" data-do="again">새 게임</button>';
    if (state.phase === 'team') return mine ? '<button type="button" class="side wide" data-do="cancel">그만두기</button>' : '';
    if (state.phase === 'rest') return restHtml(view);
    if (view.online && !view.all && !mine) return '';
    if (!mine) return `<button type="button" class="main" data-do="follow">${root.SE_ESC(me.name)} 차례로</button>`;
    if (state.phase === 'taunt') return people(state, () => true, 'data-taunt');
    if (state.phase === 'crisis') return `<button type="button" class="main" data-do="revive">${icon('revive')}부활!</button>`;
    if (state.phase === 'scout') return '<button type="button" class="main" data-do="arrange">확인</button>';
    const team = state.teamTokens ? `<button type="button" class="ability ${state.phase === 'defend' && (view.needHelp || view.short) ? 'call' : ''}" data-do="team" ${(state.canTeam === undefined ? E.canTeam(state) : state.canTeam) && !mode ? '' : 'disabled'} aria-label="합체 ${state.phase === 'defend' ? '방어' : '공격'}, ${state.teamTokens}번 남음">${icon('team')}<small>합체 ${state.teamTokens}</small></button>` : '';
    if (state.phase === 'defend') return `${team}<button type="button" class="main" data-do="defend">막기</button>`;
    if (mode === 'give') return people(state, (i) => E.canReceive(state, i), 'data-give') + '<button type="button" class="side" data-do="ability">취소</button>';
    if (mode === 'shaman') return '<button type="button" class="side wide" data-do="ability">취소</button>';

    let ability = '';
    if (ABILITY[me.job]) {
      const chosen = me.job === 'mage' ? plan && plan.damage !== undefined : NEEDS_ONE.includes(me.job) ? picked.length === 1 : true;
      ability = `<button type="button" class="ability ${suit ? `suit-${suit}` : ''}" data-do="ability" aria-pressed="${!!mode}" ${E.canUseAbility(state) && chosen ? '' : 'disabled'} title="${view.config.jobs[me.job].text}">${icon(suit || me.job)}<small>${ABILITY[me.job]}</small></button>`;
    }
    return `${ability}${team}<button type="button" class="main" data-do="play" ${plan && !plan.error ? '' : 'disabled'}>내기</button>
      <button type="button" class="side" data-do="pass" ${E.canPass(state) ? '' : 'disabled'}>${state.combo ? '그만' : '패스'}</button>`;
  }

  const tabsHtml = (view) => `<div class="tabs" role="group" aria-label="손패 볼 사람">
      ${view.state.players.map((p, i) => `<button type="button" data-tab="${i}" aria-pressed="${i === view.viewer}" class="${i === view.state.turn && !view.state.rest ? 'now' : ''} ${S.teamDone(view.state).includes(i) || (view.state.rest && view.state.rest.picks[i]) ? 'done' : ''}"
        aria-label="${root.SE_ESC(p.name)} ${p.job ? view.config.jobs[p.job].name : ''} ${p.hand.length}장">${p.job ? icon(p.job) : ''}<span>${root.SE_ESC(p.name)}</span><small>${p.hand.length}</small></button>`).join('')}
    </div>`;

  // 온라인: 내 이름과 직업
  function meHtml(view) {
    const p = view.state.players[view.viewer];
    const job = view.config.jobs[p.job];
    return `<header class="me">${icon(p.job)}<div><b>${root.SE_ESC(p.name)}</b> ${job.name}<p>${job.text}</p></div>
      ${root.SE_SPEAKER()}${root.SE_FULL()}<button type="button" data-do="menu" aria-label="메뉴">${icon('menu')}</button></header>`;
  }

  function render(el, view) {
    const { state, viewer, picked, suit } = view;
    const stop = !!(view.paused && view.paused.length) || !!state.show; // 누가 나가서 멈춤, 또는 큰 화면의 연출 중
    const mine = viewer === state.turn && state.phase !== 'over';
    const scouting = mine && state.phase === 'scout';
    const canPick = mine && !stop && ['play', 'defend', 'scout'].includes(state.phase) && !['give', 'shaman'].includes(view.mode);
    // 동료 카드는 자기 차례에 낼 수 없지만, 지휘관과 연금술사는 능력으로 고를 수 있다
    const allyOk = state.phase === 'play' && NEEDS_ONE.includes(state.players[state.turn].job) && E.canUseAbility(state);
    // 다른 사람이 내거나 막을 때 내 동료 카드를 눌러 보탠다. 보태기는 자기 손패에서만 할 수 있다
    const canOffer = !mine && !stop && ['play', 'defend'].includes(state.phase) && !state.assisted.includes(viewer);
    const offered = view.offers.filter((o) => o.player === viewer).map((o) => o.id);
    const team = state.phase === 'team' ? state.team : null;
    const cards = scouting ? E.scouted(state) : state.players[viewer].hand;
    const n = Math.max(cards.length, 1);
    el.className = `hand ${view.online ? 'full' : ''} ${view.all ? 'all' : ''} ${(state.rest ? !state.rest.picks[viewer] : mine || (team && team.need.includes(viewer) && !team.cards[viewer])) && view.online ? 'myturn' : ''} ${view.waiting || state.show ? 'waiting' : ''}`;
    el.innerHTML = `
      ${view.online ? meHtml(view) : ''}${!view.online || view.all ? tabsHtml(view) : ''}
      <div class="prompt" aria-live="polite">${promptHtml(view, mine)}</div>
      <div class="cards" style="--n:${Math.max(4, state.rules.handLimit)};--tall:${n <= 3 ? n : Math.ceil(n / 2)};--wide:${Math.max(4, n)}">
        ${cards.map((c) => {
          const on = team ? team.cards[viewer] === c.id : mine ? picked.includes(c.id) : offered.includes(c.id);
          return cardHtml(c, view, {
            picked: on, enabled: team ? !stop && E.teamCard(state, viewer, c) : canOffer ? E.assistCard(state, c) : canPick && (scouting || E.usable(c) || allyOk),
            order: scouting && on ? picked.indexOf(c.id) + 1 : 0, suit: mine && on && !team ? suit : null, rainbow: mine && on && !team && view.plan && view.plan.skill === 'rainbow',
          });
        }).join('')}
      </div>
      ${aboutHtml(view, mine, mine ? picked : offered)}
      ${assistHtml(view, mine)}
      <div class="actions">${actionsHtml(view, mine)}</div>`;
  }

  root.SE_HAND = { render, face };
})(globalThis);
