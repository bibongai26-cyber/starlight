/* 별빛 원정대 - 규칙 엔진
 * 화면과 완전히 분리된 순수 규칙입니다. DOM, 시간, 네트워크를 쓰지 않습니다.
 *   createGame(config, { players, names, seed, first, jobs }) → state
 *   apply(state, action)                → { state, events }  (원본 state는 그대로)
 *   preview(state, cardIds, options)    → 내기 전 예상 결과. options: { suit, assists }
 *   defensePlan(state, cardIds, assists) → 막기 전 예상 결과
 * state는 JSON으로 저장할 수 있어 3단계에서 그대로 동기화에 쓸 수 있습니다.
 *
 * 카드 종류 (card.kind)
 *   normal  일반: 속성과 숫자          special 특수: 속성, 숫자, 추가 효과(effect). 효과는 속성과 별개
 *   skill   스킬: card.skill 로 구분    enemy   포섭한 적: 그 적의 속성을 가진 큰 숫자의 일반 카드
 *   ally    동료: 다른 사람 차례에만. 숫자(속성, 값 1~3) 또는 효과(effect, 값 0, 속성 없음)
 *
 * action 종류
 *   { type:'play', cards:[id], assists?:[{ player, card }], suit? }
 *        assists 동료들이 보태는 동료 카드(한 사람이 한 차례에 1장), suit 마법사가 바꾼 속성
 *   { type:'pass' }
 *   { type:'defend', cards:[id], assists? }
 *   { type:'chooseNext', player }        별빛 카드 뒤 다음 차례 지정
 *   { type:'revive' }                    부활 토큰 사용
 *   { type:'give', card, player }        지휘관
 *   { type:'scout' } → { type:'arrange', order:[id] }  정찰병
 *   { type:'hex', suit }                 주술사
 *   { type:'brew', card }                연금술사
 *   { type:'gamble' }                    도박사
 *
 * phase: play | defend | chooseNext | scout | crisis | over
 */
(function (root) {
  const SCHEMA = 4;

  // ---------- 난수 (state.rng에 저장되어 같은 시드면 같은 판) ----------
  function rand(state) {
    state.rng = (state.rng + 0x6d2b79f5) >>> 0;
    let t = state.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(state, list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand(state) * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  const copy = (x) => JSON.parse(JSON.stringify(x));
  // 카드와 rules는 만든 뒤 바뀌지 않으므로 함께 쓰고, 바뀌는 부분만 복사한다
  const clone = (s) => ({
    ...s,
    players: s.players.map((p) => ({ ...p, hand: p.hand.slice() })),
    enemies: s.enemies.map((e) => ({ ...e })),
    deck: s.deck.slice(), discard: s.discard.slice(), played: s.played.slice(), assisted: s.assisted.slice(),
    stats: { ...s.stats },
  });
  const sum = (cards) => cards.reduce((n, c) => n + c.value, 0);
  const fail = (msg) => { throw new Error(msg); };

  // ---------- 준비 ----------
  // { heal: 2, draw: 1 } → ['heal', 'heal', 'draw']
  const spread = (counts) => Object.entries(counts).flatMap(([key, n]) => Array(n).fill(key));

  function buildDeck(state, config, setup, solo) {
    const deck = [];
    const suits = Object.keys(config.suits);
    const { normal, special, ally } = config.deck;
    for (const suit of suits) normal.forEach((value, i) => deck.push({ id: `normal-${suit}-${value}-${i}`, kind: 'normal', suit, value }));
    // 특수: 효과는 속성과 별개로 매판 무작위로 붙는다
    const effects = shuffle(state, spread(special.effects));
    if (effects.length !== suits.length * special.values.length) fail('config.deck.special 의 효과 장수 합이 특수 카드 수와 달라요.');
    for (const suit of suits) special.values.forEach((value, i) => deck.push({ id: `special-${suit}-${value}-${i}`, kind: 'special', suit, value, effect: effects.pop() }));
    // 동료: 숫자 카드의 속성은 골고루 돌아가며
    const order = shuffle(state, suits.slice());
    if (!solo) spread(ally.normal).forEach((value, i) => deck.push({ id: `ally-${i}`, kind: 'ally', suit: order[i % order.length], value: Number(value) }));
    if (!solo) spread(ally.effects).forEach((effect, i) => deck.push({ id: `ally-${effect}-${i}`, kind: 'ally', suit: null, value: 0, effect }));
    for (const [skill, count] of Object.entries(setup.skills)) {
      for (let i = 1; i <= count; i++) deck.push({ id: `skill-${skill}-${i}`, kind: 'skill', skill, suit: null, value: 0 });
    }
    return deck;
  }

  function buildEnemies(state, config, setup) {
    const enemies = [];
    for (const [t, tier] of config.tiers.entries()) {
      const suits = shuffle(state, Object.keys(config.suits));
      for (let i = 0; i < tier.count; i++) {
        const suit = suits[i % suits.length];
        enemies.push({
          id: `${tier.id}-${suit}`, tier: tier.id, tierName: tier.name, suit,
          art: suit,        // 그림은 처음 속성 기준 (주술사가 속성을 바꿔도 모습은 그대로)
          name: config.enemyNames[tier.id][suit],
          maxHp: setup.hp[t], hp: setup.hp[t], baseAtk: setup.atk[t], value: tier.value,
          shield: 0,        // 방벽으로 줄인 공격력 (적용 중)
          outcome: null,    // null | 'defeated' | 'recruited'
        });
      }
    }
    return enemies;
  }

  function createGame(config, options) {
    const opt = options || {};
    const count = opt.players || config.defaultPlayers;
    const setup = config.players[count] || fail('지원하지 않는 인원입니다.');
    const seed = (opt.seed === undefined ? Math.floor(Math.random() * 4294967296) : opt.seed) >>> 0;
    const beats = {};
    for (const [id, s] of Object.entries(config.suits)) beats[id] = s.beats;
    const state = {
      schema: SCHEMA, seed, rng: seed,
      rules: {
        handLimit: setup.hand, beats,
        affinity: copy(config.affinity),
        stunMultiplier: config.stunMultiplier,
        abilityPer: config.abilityPer,
        jobs: copy(config.jobs),
      },
      players: [], deck: [], discard: [], played: [],
      enemies: [], enemyIndex: 0,
      turn: 0, phase: 'play', crisis: null, passStreak: 0,
      stunned: false,      // 약화: 이번 차례의 반격만 약해짐
      assisted: [],        // 이번 차례에 동료 카드를 이미 보탠 사람
      reviveTokens: setup.revive || config.reviveTokens,
      result: null,        // null | 'win' | 'lose'
      stats: { turns: 0, damage: 0, recruited: 0, passes: 0 },
    };
    state.enemies = buildEnemies(state, config, setup);
    state.deck = shuffle(state, buildDeck(state, config, setup, count === 1)); // deck[0]이 맨 위
    // 직업은 겹치지 않게 무작위. opt.jobs로 직접 정하거나 false로 끌 수 있음
    const jobs = opt.jobs || (opt.jobs === false ? [] : shuffle(state, Object.keys(config.jobs).filter((j) => count > 1 || !config.jobs[j].team)));
    for (let i = 0; i < count; i++) {
      state.players.push({ name: (opt.names && opt.names[i]) || `${i + 1}번`, hand: [], job: jobs[i] || null, used: null });
    }
    for (let r = 0; r < setup.hand; r++) {
      for (const p of state.players) p.hand.push(state.deck.shift());
    }
    state.turn = opt.first === undefined ? Math.floor(rand(state) * count) : opt.first;
    return state;
  }

  // ---------- 조회 ----------
  const suitsOf = (state) => Object.keys(state.rules.beats);
  const enemyOf = (state) => state.enemies[state.enemyIndex];
  const attackOf = (enemy) => Math.max(0, enemy.baseAtk - enemy.shield);
  /** 지금 차례에 실제로 들어올 반격 */
  const counterOf = (state) => Math.floor(attackOf(enemyOf(state)) * (state.stunned ? state.rules.stunMultiplier : 1));
  const canPass = (state) => state.phase === 'play' && state.passStreak < Math.max(1, state.players.length - 1); // 솔로는 연속으로 패스할 수 없음

  const isPlain = (card) => card.kind === 'normal' || card.kind === 'enemy'; // 일반 카드 (포섭한 적도 일반 카드)
  const usable = (card) => card.kind !== 'ally';                 // 자기 차례에 쓸 수 있는 카드
  const guardValue = (cards) => sum(cards.filter(usable));        // 막는 데 쓸 수 있는 합

  const jobRule = (state, player, job) => (state.players[player].job === job ? state.rules.jobs[job] : null);
  /** 막을 때 더해지는 값: 자기가 기사이거나, 동료 중에 수호자가 있을 때 */
  function defenseBonus(state, player) {
    let n = 0;
    state.players.forEach((p, i) => {
      if (p.job === 'knight' && i === player) n += state.rules.jobs.knight.bonus;
      if (p.job === 'guardian' && i !== player) n += state.rules.jobs.guardian.bonus;
    });
    return n;
  }

  /** 카드 속성과 적 속성의 상성: 'strong' | 'weak' | null */
  function affinity(state, suit, enemySuit) {
    if (state.rules.beats[suit] === enemySuit) return 'strong';
    if (state.rules.beats[enemySuit] === suit) return 'weak';
    return null;
  }
  function multiplier(state, player, suit) {
    const a = affinity(state, suit, enemyOf(state).suit);
    if (a === 'strong') return state.rules.affinity.strong;
    if (a === 'weak') return state.players[player].job === 'archer' ? 1 : state.rules.affinity.weak;
    return 1;
  }

  // 직접 쓰는 능력: 적(또는 단계)이 바뀌면 다시 쓸 수 있음
  const abilityKey = (state) => (state.rules.abilityPer === 'tier' ? enemyOf(state).tier : enemyOf(state).id);
  function abilityReady(state, player) {
    const p = state.players[player];
    return !!(p.job && state.rules.jobs[p.job].active) && p.used !== abilityKey(state);
  }
  const canReceive = (state, i) => i !== state.turn && !!state.players[i] && state.players[i].hand.length < state.rules.handLimit;
  /** 지금 차례인 사람이 능력을 쓸 수 있는지 */
  function canUseAbility(state) {
    if (state.phase !== 'play' || !abilityReady(state, state.turn)) return false;
    const { job, hand } = state.players[state.turn];
    switch (job) {
      case 'scout': return state.deck.length > 1;
      case 'commander': return hand.length > 1 && state.players.some((_, i) => canReceive(state, i));
      case 'mage': return hand.some((c) => usable(c) && c.kind !== 'skill');
      case 'alchemist': return hand.length > 0 && state.deck.length > 0;
      case 'gambler': return hand.length > 0 && state.deck.length >= hand.length;
      default: return true;
    }
  }

  /** 이 카드들을 함께 낼 수 있으면 null, 아니면 이유 */
  function playError(state, cards) {
    if (!cards.length) return '낼 카드를 고르세요.';
    if (!cards.every(usable)) return '동료 카드는 다른 사람 차례에만 쓸 수 있어요.';
    if (cards.length === 1) return null;
    if (cards.some((c) => c.kind === 'skill')) return '스킬 카드는 한 장만 낼 수 있어요.';
    if (cards.some((c) => c.value !== cards[0].value)) return '같은 숫자끼리만 함께 낼 수 있어요.';
    return null;
  }

  /** 지금 보탤 수 있는 동료 카드 목록: [{ player, card }]. 낼 때와 막을 때 모두, 한 사람이 한 차례에 1장 */
  function assistOptions(state) {
    if (state.phase !== 'play' && state.phase !== 'defend') return [];
    return state.players.flatMap((p, player) => (player === state.turn || state.assisted.includes(player) ? []
      : p.hand.filter((c) => c.kind === 'ally').map((card) => ({ player, card }))));
  }
  // value: 음유시인까지 더한 값. 효과 카드의 값은 효과 크기에만 더해지고 피해나 방어에는 안 들어간다
  function readAssists(state, list) {
    const seen = new Set(state.assisted);
    return (list || []).map(({ player, card: id }) => {
      if (player === state.turn || !state.players[player] || seen.has(player)) fail('동료 카드는 한 사람이 한 차례에 한 장만 보탤 수 있어요.');
      seen.add(player);
      const card = state.players[player].hand.find((c) => c.id === id);
      if (!card || card.kind !== 'ally') fail('동료 카드가 아니에요.');
      return { player, card, value: card.value + (jobRule(state, player, 'bard') || { bonus: 0 }).bonus };
    });
  }

  function pick(hand, ids) {
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) fail('카드를 잘못 골랐어요.');
    return ids.map((id) => hand.find((c) => c.id === id) || fail('손에 없는 카드예요.'));
  }

  function preview(state, ids, options) {
    const { suit, assists } = options || {};
    const me = state.turn;
    const cards = pick(state.players[me].hand, ids);
    const error = playError(state, cards);
    if (error) return { error };
    if (cards[0].kind === 'skill') return { skill: cards[0].skill };
    const enemy = enemyOf(state);
    const helpers = readAssists(state, assists);

    // 피해: 카드마다 상성을 따로 계산해 더하고, 마지막에 올림
    const smith = (jobRule(state, me, 'smith') || { bonus: 0 }).bonus;
    const hunter = (jobRule(state, me, 'hunter') || { bonus: 0 }).bonus;
    let power = 0;
    for (const c of cards) power += c.value * multiplier(state, me, suit || c.suit) + (isPlain(c) ? smith : 0);
    for (const h of helpers) if (h.card.suit) power += h.value * multiplier(state, h.player, h.card.suit);
    if (cards.some((c) => affinity(state, suit || c.suit, enemy.suit) === 'strong')) power += hunter;

    const damage = Math.ceil(power);
    const hpAfter = enemy.hp - damage;
    const over = (jobRule(state, me, 'rogue') || { over: 0 }).over;
    const fx = effectPlan(state, [...cards, ...helpers.map((h) => h.card)], sum(cards) + helpers.reduce((n, h) => n + h.value, 0));
    return { ...fx, damage, hpAfter, outcome: hpAfter > 0 ? null : -hpAfter <= over ? 'recruited' : 'defeated', helpers };
  }

  // 추가 효과: 카드에 붙은 효과가 종류마다 한 번씩, 합계(total)만큼 일어난다
  function effectPlan(state, cards, total) {
    const active = Object.keys(EFFECT).filter((e) => cards.some((c) => c.effect === e));
    const atk = Math.max(0, attackOf(enemyOf(state)) - (active.includes('guard') ? total : 0));
    return {
      total, active,
      heal: active.includes('heal') ? total + (jobRule(state, state.turn, 'cleric') || { bonus: 0 }).bonus : 0,
      counter: Math.floor(atk * (state.stunned || active.includes('stun') ? state.rules.stunMultiplier : 1)),
    };
  }

  /** 막기 예상: { got 방어 합, counter 막아야 할 공격, ok, active, heal, total } */
  function defensePlan(state, ids, assists) {
    const cards = pick(state.players[state.turn].hand, ids);
    if (!cards.every(usable)) fail('내 동료 카드로는 막을 수 없어요.');
    const helpers = readAssists(state, assists);
    const guard = sum(cards) + helpers.reduce((n, h) => n + (h.card.suit ? h.value : 0), 0);
    // 버린 내 카드의 추가 효과는 일어나지 않고, 동료가 보탠 효과만 일어난다
    const fx = effectPlan(state, helpers.map((h) => h.card), sum(cards) + helpers.reduce((n, h) => n + h.value, 0));
    const got = guard + defenseBonus(state, state.turn);
    return { ...fx, got, ok: got >= fx.counter, helpers };
  }

  /** 손패를 다 쓰고 동료들이 모두 도우면 막을 수 있는지 */
  function canDefend(state) {
    const mine = state.players[state.turn].hand.filter(usable);
    if (sum(mine) + defenseBonus(state, state.turn) >= counterOf(state)) return true;
    const ids = mine.map((c) => c.id);
    // 사람마다 쓸모 있는 카드만: 가장 큰 숫자, 방벽, 약화
    const byPlayer = new Map();
    for (const { player, card } of assistOptions({ ...state, phase: 'defend' })) {
      const key = card.suit ? 'number' : card.effect;
      if (key === 'heal' || key === 'draw') continue;
      const best = byPlayer.get(player) || byPlayer.set(player, {}).get(player);
      if (!best[key] || best[key].value < card.value) best[key] = card;
    }
    const list = [...byPlayer].map(([player, best]) => Object.values(best).map((c) => ({ player, card: c.id })));
    const search = (i, chosen) => (i === list.length ? chosen.length > 0 && defensePlan(state, ids, chosen).ok : list[i].some((h) => search(i + 1, [...chosen, h])));
    return search(0, []);
  }

  /** 정찰병이 보고 있는 카드 (본인에게만 보여 줄 것) */
  const scouted = (state) => (state.phase === 'scout' ? state.deck.slice(0, state.rules.jobs.scout.look) : []);

  // ---------- 진행 ----------
  function drawTo(state, player) {
    const card = state.deck.shift();
    state.players[player].hand.push(card);
    return card;
  }

  function startTurn(state, player, events) {
    state.turn = player;
    state.phase = 'play';
    state.stunned = false;
    state.assisted = [];
    events.push({ type: 'turn', player });
    checkStuck(state, events);
  }

  // 낼 카드가 없고 패스도 못 하면 위기 (손패를 바꾸는 능력이 남아 있으면 아직 아님)
  function checkStuck(state, events) {
    const me = state.players[state.turn];
    if (me.hand.some(usable) || canPass(state)) return;
    if (['alchemist', 'gambler'].includes(me.job) && canUseAbility(state)) return;
    enterCrisis(state, 'stuck', events);
  }

  function enterCrisis(state, reason, events) {
    if (state.reviveTokens > 0) {
      state.phase = 'crisis';
      state.crisis = reason;
      events.push({ type: 'crisis', reason, player: state.turn });
    } else {
      finish(state, 'lose', events, reason);
    }
  }

  function finish(state, result, events, reason) {
    state.phase = 'over';
    state.result = result;
    events.push({ type: 'over', result, reason: reason || null, player: state.turn });
  }

  function nextPlayer(state) { return (state.turn + 1) % state.players.length; }

  function counterAttack(state, events) {
    const atk = counterOf(state);
    if (atk === 0) {
      events.push({ type: 'noCounter', player: state.turn });
      startTurn(state, nextPlayer(state), events);
      return;
    }
    events.push({ type: 'counter', player: state.turn, attack: atk });
    if (canDefend(state)) state.phase = 'defend';
    else enterCrisis(state, 'counter', events);
  }

  // 스킬 카드. 새 스킬은 여기에 추가하고 config.skills 와 players.*.skills 에 장수를 적는다.
  const SKILL = {
    wild(state, events) {
      if (state.players.length > 1) state.phase = 'chooseNext';
      else startTurn(state, 0, events); // 솔로: 고를 사람이 없으니 바로 이어서
    },
  };

  // 추가 효과의 동작. 일어나는 순서대로 적는다. plan 은 effectPlan 의 결과
  const EFFECT = {
    heal(state, plan, events) {
      shuffle(state, state.discard);
      const back = state.discard.splice(0, plan.heal);
      state.deck.push(...back);
      events.push({ type: 'heal', count: back.length });
    },
    draw(state, plan, events) {
      const draws = [];
      let i = state.turn;
      let fullInRow = 0;
      while (draws.length < plan.total && state.deck.length && fullInRow < state.players.length) {
        if (state.players[i].hand.length < state.rules.handLimit) {
          draws.push({ player: i, card: drawTo(state, i) });
          fullInRow = 0;
        } else fullInRow++;
        i = (i + 1) % state.players.length;
      }
      events.push({ type: 'draw', draws });
    },
    guard(state, plan, events) {
      const enemy = enemyOf(state);
      enemy.shield += plan.total;
      events.push({ type: 'shield', amount: plan.total, attack: attackOf(enemy) });
    },
    stun(state, plan, events) {
      state.stunned = true;
      events.push({ type: 'stun' });
    },
  };

  // 동료들이 보탠 카드를 손에서 빼고, 이번 차례에 도왔다고 적는다
  function takeHelpers(state, helpers) {
    for (const h of helpers) {
      state.players[h.player].hand = state.players[h.player].hand.filter((c) => c !== h.card);
      state.assisted.push(h.player);
    }
    return helpers.map((h) => h.card);
  }

  function resolvePlay(state, cards, action, events) {
    const enemy = enemyOf(state);
    const plan = preview(state, action.cards, action);
    const helpers = plan.helpers || [];
    const me = state.players[state.turn];
    me.hand = me.hand.filter((c) => !cards.includes(c));
    state.played.push(...cards, ...takeHelpers(state, helpers));
    state.passStreak = 0;
    state.stats.turns++;
    events.push({ type: 'play', player: state.turn, cards, suit: action.suit || null, assists: helpers.map(({ player, card }) => ({ player, card })) });

    if (plan.skill) { SKILL[plan.skill](state, events); return; }

    for (const e of plan.active) EFFECT[e](state, plan, events);

    enemy.hp = plan.hpAfter;
    state.stats.damage += plan.damage;
    events.push({ type: 'damage', amount: plan.damage, hp: Math.max(0, enemy.hp) });

    if (!plan.outcome) { counterAttack(state, events); return; }

    // 처치: 적 앞에 쌓인 카드는 버린 더미로
    enemy.outcome = plan.outcome;
    events.push({ type: plan.outcome, enemy: enemy.name, value: enemy.value });
    state.discard.push(...state.played);
    state.played = [];
    if (plan.outcome === 'recruited') state.stats.recruited++;
    if (state.enemyIndex === state.enemies.length - 1) { finish(state, 'win', events); return; }

    const card = { id: `enemy-${enemy.id}`, kind: 'enemy', suit: enemy.suit, value: enemy.value, name: enemy.name, tier: enemy.tier, art: enemy.art };
    if (plan.outcome === 'recruited') state.deck.unshift(card);
    else state.discard.push(card);
    state.enemyIndex++;
    events.push({ type: 'enemy', enemy: enemyOf(state).name });
    startTurn(state, state.turn, events); // 같은 사람이 이어서
  }

  function apply(prev, action) {
    const state = clone(prev);
    const events = [];
    const me = state.players[state.turn];
    const need = (phase) => { if (state.phase !== phase) fail('지금은 할 수 없는 행동이에요.'); };
    const ability = (job) => {
      need('play');
      if (me.job !== job || !canUseAbility(state)) fail('지금은 능력을 쓸 수 없어요.');
      me.used = abilityKey(state);
    };

    switch (action.type) {
      case 'play': {
        need('play');
        const cards = pick(me.hand, action.cards);
        const error = playError(state, cards);
        if (error) fail(error);
        const skill = cards[0].kind === 'skill';
        if (skill && action.assists && action.assists.length) fail('스킬 카드에는 동료 카드를 보탤 수 없어요.');
        if (action.suit) {
          if (skill || !suitsOf(state).includes(action.suit)) fail('이 카드는 속성을 바꿀 수 없어요.');
          ability('mage');
        }
        resolvePlay(state, cards, action, events);
        break;
      }
      case 'pass':
        need('play');
        if (!canPass(state)) fail('다른 모두가 패스해서 이번에는 패스할 수 없어요.');
        state.passStreak++;
        state.stats.turns++;
        state.stats.passes++;
        events.push({ type: 'pass', player: state.turn });
        counterAttack(state, events);
        break;
      case 'defend': {
        need('defend');
        const plan = defensePlan(state, action.cards, action.assists);
        if (!plan.ok) fail('방어 값이 모자라요.');
        const cards = pick(me.hand, action.cards);
        me.hand = me.hand.filter((c) => !cards.includes(c));
        const helped = takeHelpers(state, plan.helpers);
        events.push({ type: 'defend', player: state.turn, cards, assists: plan.helpers.map(({ player, card }) => ({ player, card })) });
        for (const e of plan.active) EFFECT[e](state, plan, events);
        state.discard.push(...cards, ...helped);
        startTurn(state, nextPlayer(state), events);
        break;
      }
      case 'chooseNext':
        need('chooseNext');
        if (!state.players[action.player]) fail('없는 사람이에요.');
        startTurn(state, action.player, events);
        break;
      case 'revive': {
        need('crisis');
        const reason = state.crisis;
        const limit = state.rules.handLimit;
        state.reviveTokens--;
        state.crisis = null;
        state.discard.push(...me.hand);
        me.hand = [];
        // 뽑기 더미에서 먼저 뽑고, 모자란 만큼만 버린 더미에서 무작위로 가져온다
        while (me.hand.length < limit && state.deck.length) drawTo(state, state.turn);
        let picked = 0;
        while (me.hand.length < limit && state.discard.length) {
          me.hand.push(state.discard.splice(Math.floor(rand(state) * state.discard.length), 1)[0]);
          picked++;
        }
        events.push({ type: 'revive', player: state.turn, count: me.hand.length, fromDiscard: picked });
        // 반격을 못 막은 경우: 반격 무효, 다음 사람. 막다른 경우: 새 손패로 이어서.
        startTurn(state, reason === 'counter' ? nextPlayer(state) : state.turn, events);
        break;
      }
      case 'give': {
        ability('commander');
        if (!canReceive(state, action.player)) fail('손패가 가득 찬 사람에게는 줄 수 없어요.');
        const [card] = pick(me.hand, [action.card]);
        me.hand = me.hand.filter((c) => c !== card);
        state.players[action.player].hand.push(card);
        events.push({ type: 'give', player: state.turn, to: action.player, card });
        checkStuck(state, events);
        break;
      }
      case 'scout':
        ability('scout');
        state.phase = 'scout';
        events.push({ type: 'scout', player: state.turn });
        break;
      case 'arrange': {
        need('scout');
        const top = scouted(state);
        const cards = pick(top, action.order);
        if (cards.length !== top.length) fail('본 카드를 모두 골라 주세요.');
        state.deck.splice(0, top.length, ...cards);
        state.phase = 'play';
        events.push({ type: 'arrange', player: state.turn });
        break;
      }
      case 'hex': {
        const enemy = enemyOf(state);
        if (!suitsOf(state).includes(action.suit) || action.suit === enemy.suit) fail('다른 속성을 골라 주세요.');
        ability('shaman');
        enemy.suit = action.suit;
        events.push({ type: 'hex', player: state.turn, suit: action.suit });
        break;
      }
      case 'brew': {
        ability('alchemist');
        const [card] = pick(me.hand, [action.card]);
        me.hand = me.hand.filter((c) => c !== card);
        state.discard.push(card);
        const draws = [];
        while (draws.length < state.rules.jobs.alchemist.draw && state.deck.length && me.hand.length < state.rules.handLimit) {
          draws.push({ player: state.turn, card: drawTo(state, state.turn) });
        }
        events.push({ type: 'brew', player: state.turn }, { type: 'draw', draws });
        checkStuck(state, events);
        break;
      }
      case 'gamble': {
        ability('gambler');
        const count = me.hand.length;
        state.discard.push(...me.hand);
        me.hand = [];
        const draws = [];
        for (let i = 0; i < count; i++) draws.push({ player: state.turn, card: drawTo(state, state.turn) });
        events.push({ type: 'gamble', player: state.turn }, { type: 'draw', draws });
        checkStuck(state, events);
        break;
      }
      default: fail('알 수 없는 행동이에요.');
    }
    return { state, events };
  }

  const api = {
    SCHEMA, createGame, apply, preview, defensePlan, canDefend, playError, assistOptions, canPass, canUseAbility, canReceive, abilityReady,
    affinity, defenseBonus, guardValue, usable, scouted, suitsOf, enemyOf, attackOf, counterOf, sum,
  };
  root.SE_ENGINE = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
