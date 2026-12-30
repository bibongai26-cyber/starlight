/* 별빛 원정대 - 규칙 엔진
 * 화면과 완전히 분리된 순수 규칙입니다. DOM, 시간, 네트워크를 쓰지 않습니다.
 *   createGame(config, { players, names, seed }) → state
 *   apply(state, action)                         → { state, events }  (원본 state는 그대로)
 *   preview(state, cardIds)                      → 내기 전 예상 결과
 * state는 JSON으로 저장할 수 있어 3단계에서 그대로 동기화에 쓸 수 있습니다.
 *
 * action 종류
 *   { type:'play', cards:[id], suit? } 카드 내기. suit는 마법사가 속성을 바꿀 때만
 *   { type:'pass' }
 *   { type:'defend', cards:[id] }
 *   { type:'chooseNext', player:n } 만능 카드 뒤 다음 차례 지정
 *   { type:'revive' }               부활 토큰 사용
 *   { type:'give', card:id, player:n }  지휘관: 동료에게 카드 주기
 *   { type:'scout' }                정찰병: 뽑기 더미 위를 보기 → phase 'scout'
 *   { type:'arrange', order:[id] }  정찰병: 본 카드의 순서 정하기
 *
 * phase: play | defend | chooseNext | scout | crisis | over
 */
(function (root) {
  const SUITS = ['fire', 'water', 'wind', 'earth'];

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

  const clone = (x) => JSON.parse(JSON.stringify(x));
  const sum = (cards) => cards.reduce((n, c) => n + c.value, 0);
  const fail = (msg) => { throw new Error(msg); };

  // ---------- 준비 ----------
  function buildDeck(config, wilds) {
    const deck = [];
    for (const suit of SUITS) {
      for (let v = config.minNumber; v <= config.maxNumber; v++) {
        deck.push({ id: `${suit}-${v}`, kind: 'number', suit, value: v });
      }
      deck.push({ id: `${suit}-ally`, kind: 'ally', suit, value: config.allyValue });
    }
    for (let i = 1; i <= wilds; i++) {
      deck.push({ id: `wild-${i}`, kind: 'wild', suit: null, value: config.wildValue });
    }
    return deck;
  }

  function buildEnemies(state, config, setup) {
    const enemies = [];
    for (const [t, tier] of config.tiers.entries()) {
      const suits = shuffle(state, SUITS.slice());
      for (let i = 0; i < tier.count; i++) {
        const suit = suits[i % suits.length];
        enemies.push({
          id: `${tier.id}-${suit}`, tier: tier.id, tierName: tier.name, suit,
          name: config.enemyNames[tier.id][suit],
          maxHp: setup.hp[t], hp: setup.hp[t], baseAtk: setup.atk[t], value: tier.value,
          shield: 0,        // 땅 카드로 줄인 공격력 (적용 중)
          blockedShield: 0, // 면역 때문에 막힌 땅 카드 값 (만능 카드를 내면 적용)
          immune: true, outcome: null, // outcome: null | 'defeated' | 'recruited'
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
    const state = {
      schema: 2, seed, rng: seed,
      rules: {
        handLimit: setup.hand,
        fireMultiplier: config.fireMultiplier,
        sameNumberLimit: config.sameNumberLimit,
        abilityPer: config.abilityPer,
        jobs: clone(config.jobs),
      },
      players: [], deck: [], discard: [], played: [],
      enemies: [], enemyIndex: 0,
      turn: 0, phase: 'play', crisis: null, passStreak: 0,
      reviveTokens: config.reviveTokens,
      result: null, // null | 'win' | 'lose'
      stats: { turns: 0, damage: 0, recruited: 0, passes: 0 },
    };
    state.enemies = buildEnemies(state, config, setup);
    state.deck = shuffle(state, buildDeck(config, setup.wilds)); // deck[0]이 맨 위
    // 직업은 겹치지 않게 무작위. opt.jobs로 직접 정하거나 false로 끌 수 있음
    const jobs = opt.jobs || (opt.jobs === false ? [] : shuffle(state, Object.keys(config.jobs)));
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
  const enemyOf = (state) => state.enemies[state.enemyIndex];
  const attackOf = (enemy) => Math.max(0, enemy.baseAtk - enemy.shield);
  const canPass = (state) => state.phase === 'play' && state.passStreak < state.players.length - 1;

  const jobRule = (state, player, job) => (state.players[player].job === job ? state.rules.jobs[job] : null);
  const defenseBonus = (state, player) => (jobRule(state, player, 'knight') || { bonus: 0 }).bonus;

  // 직접 쓰는 능력: 적(또는 단계)이 바뀌면 다시 쓸 수 있음
  const abilityKey = (state) => (state.rules.abilityPer === 'tier' ? enemyOf(state).tier : enemyOf(state).id);
  function abilityReady(state, player) {
    const p = state.players[player];
    return !!(p.job && state.rules.jobs[p.job].active) && p.used !== abilityKey(state);
  }
  /** 지금 차례인 사람이 능력을 쓸 수 있는지 (지휘관은 줄 사람이 있어야 함) */
  function canUseAbility(state) {
    if (state.phase !== 'play' || !abilityReady(state, state.turn)) return false;
    const me = state.players[state.turn];
    if (me.job === 'scout') return state.deck.length > 1;
    if (me.job === 'commander') return me.hand.length > 1 && state.players.some((_, i) => canReceive(state, i));
    return me.hand.length > 0;
  }
  const canReceive = (state, i) => i !== state.turn && !!state.players[i] && state.players[i].hand.length < state.rules.handLimit;

  /** 이 카드들을 함께 낼 수 있으면 null, 아니면 이유 */
  function playError(state, cards) {
    if (!cards.length) return '낼 카드를 고르세요.';
    if (cards.length === 1) return null;
    if (cards.some((c) => c.kind === 'wild')) return '만능 카드는 한 장만 낼 수 있어요.';
    if (cards.length === 2 && cards.some((c) => c.kind === 'ally')) return null;
    if (cards.some((c) => c.value !== cards[0].value)) {
      return '같은 숫자끼리, 또는 동료와 카드 1장만 함께 낼 수 있어요.';
    }
    if (sum(cards) > state.rules.sameNumberLimit) {
      return `같은 숫자는 합이 ${state.rules.sameNumberLimit} 이하여야 해요.`;
    }
    return null;
  }

  function pick(hand, ids) {
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) fail('카드를 잘못 골랐어요.');
    return ids.map((id) => hand.find((c) => c.id === id) || fail('손에 없는 카드예요.'));
  }

  function preview(state, ids, suit) {
    const cards = pick(state.players[state.turn].hand, ids);
    const error = playError(state, cards);
    if (error) return { error };
    if (cards[0].kind === 'wild') return { wild: true };
    const enemy = enemyOf(state);
    const total = sum(cards);
    const suits = SUITS.filter((s) => (suit ? s === suit : cards.some((c) => c.suit === s)));
    const active = suits.filter((s) => !(enemy.immune && enemy.suit === s));
    const damage = total * (active.includes('fire') ? state.rules.fireMultiplier : 1);
    const hpAfter = enemy.hp - damage;
    const over = (jobRule(state, state.turn, 'rogue') || { over: 0 }).over;
    return {
      total, damage, hpAfter, active,
      heal: active.includes('water') ? total + (jobRule(state, state.turn, 'cleric') || { bonus: 0 }).bonus : 0, blocked: suits.filter((s) => !active.includes(s)),
      outcome: hpAfter > 0 ? null : -hpAfter <= over ? 'recruited' : 'defeated',
    };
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
    events.push({ type: 'turn', player });
    checkStuck(state, events);
  }

  // 낼 카드가 없고 패스도 못 하면 위기
  function checkStuck(state, events) {
    if (!state.players[state.turn].hand.length && !canPass(state)) enterCrisis(state, 'stuck', events);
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
    const atk = attackOf(enemyOf(state));
    if (atk === 0) {
      events.push({ type: 'noCounter', player: state.turn });
      startTurn(state, nextPlayer(state), events);
      return;
    }
    events.push({ type: 'counter', player: state.turn, attack: atk });
    if (sum(state.players[state.turn].hand) + defenseBonus(state, state.turn) < atk) enterCrisis(state, 'counter', events);
    else state.phase = 'defend';
  }

  function resolvePlay(state, cards, suit, events) {
    const enemy = enemyOf(state);
    const me = state.players[state.turn];
    const plan = preview(state, cards.map((c) => c.id), suit);
    me.hand = me.hand.filter((c) => !cards.includes(c));
    state.played.push(...cards);
    state.passStreak = 0;
    state.stats.turns++;
    events.push({ type: 'play', player: state.turn, cards, suit: suit || null });

    if (plan.wild) {
      enemy.immune = false;
      events.push({ type: 'immunityOff', restored: enemy.blockedShield });
      enemy.shield += enemy.blockedShield;
      enemy.blockedShield = 0;
      state.phase = 'chooseNext';
      return;
    }

    for (const suit of plan.blocked) events.push({ type: 'blocked', suit });

    // 속성 효과: 물 → 바람 → 땅 → 불(피해에 포함)
    if (plan.active.includes('water')) {
      shuffle(state, state.discard);
      const back = state.discard.splice(0, plan.heal);
      state.deck.push(...back);
      events.push({ type: 'heal', count: back.length });
    }
    if (plan.active.includes('wind')) {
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
    }
    if (plan.active.includes('earth')) {
      enemy.shield += plan.total;
      events.push({ type: 'shield', amount: plan.total, attack: attackOf(enemy) });
    } else if (plan.blocked.includes('earth')) {
      enemy.blockedShield += plan.total;
    }

    enemy.hp = plan.hpAfter;
    state.stats.damage += plan.damage;
    events.push({ type: 'damage', amount: plan.damage, doubled: plan.active.includes('fire'), hp: Math.max(0, enemy.hp) });

    if (!plan.outcome) { counterAttack(state, events); return; }

    // 처치: 적 앞에 쌓인 카드는 버린 더미로
    enemy.outcome = plan.outcome;
    events.push({ type: plan.outcome, enemy: enemy.name, value: enemy.value });
    state.discard.push(...state.played);
    state.played = [];
    const last = state.enemyIndex === state.enemies.length - 1;
    if (plan.outcome === 'recruited') state.stats.recruited++;
    if (last) { finish(state, 'win', events); return; }

    const card = { id: `enemy-${enemy.id}`, kind: 'enemy', suit: enemy.suit, value: enemy.value, name: enemy.name };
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

    switch (action.type) {
      case 'play': {
        need('play');
        const cards = pick(me.hand, action.cards);
        const error = playError(state, cards);
        if (error) fail(error);
        if (action.suit) {
          if (me.job !== 'mage' || !canUseAbility(state)) fail('지금은 속성을 바꿀 수 없어요.');
          if (!SUITS.includes(action.suit) || cards[0].kind === 'wild') fail('이 카드는 속성을 바꿀 수 없어요.');
          me.used = abilityKey(state);
        }
        resolvePlay(state, cards, action.suit, events);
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
        const cards = pick(me.hand, action.cards);
        if (sum(cards) + defenseBonus(state, state.turn) < attackOf(enemyOf(state))) fail('방어 값이 모자라요.');
        me.hand = me.hand.filter((c) => !cards.includes(c));
        state.discard.push(...cards);
        events.push({ type: 'defend', player: state.turn, cards });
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
        need('play');
        if (me.job !== 'commander' || !canUseAbility(state)) fail('지금은 카드를 줄 수 없어요.');
        if (!canReceive(state, action.player)) fail('손패가 가득 찬 사람에게는 줄 수 없어요.');
        const [card] = pick(me.hand, [action.card]);
        me.hand = me.hand.filter((c) => c !== card);
        state.players[action.player].hand.push(card);
        me.used = abilityKey(state);
        events.push({ type: 'give', player: state.turn, to: action.player, card });
        break;
      }
      case 'scout':
        need('play');
        if (me.job !== 'scout' || !canUseAbility(state)) fail('지금은 미리 볼 수 없어요.');
        me.used = abilityKey(state);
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
      default: fail('알 수 없는 행동이에요.');
    }
    return { state, events };
  }

  const api = { SUITS, createGame, apply, preview, playError, canPass, canUseAbility, canReceive, abilityReady, defenseBonus, scouted, enemyOf, attackOf, sum };
  root.SE_ENGINE = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
