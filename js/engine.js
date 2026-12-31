/* 별빛 원정대 - 규칙 엔진
 * 화면과 완전히 분리된 순수 규칙입니다. DOM, 시간, 네트워크를 쓰지 않습니다.
 *   createGame(config, { players, names, seed, first, jobs, length }) → state   length 는 적의 수(5~10, 안 정하면 무작위)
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
 *        별빛은 낼 때도 막을 때도 다른 카드와 함께 낼 수 있다. 낼 때는 반격 없이, 막을 때는 공격을 모두 막고 다음 사람 차례로
 *   { type:'taunt', player }             도발: 이번 반격을 받을 사람 지정
 *   { type:'revive' }                    부활 토큰 사용
 *   { type:'give', card, player }        지휘관
 *   { type:'scout' } → { type:'arrange', order:[id] }  정찰병
 *   { type:'hex', suit }                 주술사
 *   { type:'brew', card }                연금술사
 *   { type:'gamble' }                    도박사
 *   { type:'team' }                      합체 준비. 낼 차례면 합체 공격, 막을 차례면 합체 방어. 그 뒤 각자
 *       → { type:'join', player, card }  한 장 고르기 (card 가 null 이면 거두기)
 *       → { type:'strike' }              모두 골랐으면 한꺼번에 내기   { type:'cancel' } 그만두기
 *   { type:'rest', player, pick }        쉼터에서 고르기. pick: 'hand' | 'skill' | 'token', null 이면 거두기. 모두 고르면 바로 떠난다
 *
 * phase: play | team | defend | taunt | scout | rest | crisis | over
 * 반격은 언제나 defend 로 먼저 막아 본다. 모두 힘을 모아도 못 막는 반격이면 막는 순간 쓰러지고(crisis) 부활한다
 * 연격으로 이어서 내는 중이면 phase 는 play, state.combo 는 true. 이때의 pass 는 "그만 내기"이고 바로 반격을 받는다
 * 합체 방어는 막은 만큼 이번 반격을 줄인다(state.blocked). 다 막았으면 다음 차례로, 남았으면 defend 로 돌아가 평소처럼 막는다
 */
(function (root) {
  const SCHEMA = 10;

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
    team: s.team && { ...s.team, cards: { ...s.team.cards } },
    rest: s.rest && { picks: { ...s.rest.picks } },
    stats: { ...s.stats },
  });
  const sum = (cards) => cards.reduce((n, c) => n + c.value, 0);
  const fail = (msg) => { throw new Error(msg); };

  // ---------- 준비 ----------
  // { heal: 2, draw: 1 } → ['heal', 'heal', 'draw']
  const spread = (counts) => Object.entries(counts).flatMap(([key, n]) => Array(n).fill(key));

  function buildDeck(state, config, setup) {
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
    spread(ally.normal).forEach((value, i) => deck.push({ id: `ally-${i}`, kind: 'ally', suit: order[i % order.length], value: Number(value) }));
    spread(ally.effects).forEach((effect, i) => deck.push({ id: `ally-${effect}-${i}`, kind: 'ally', suit: null, value: 0, effect }));
    for (const [skill, count] of Object.entries(setup.skills)) {
      for (let i = 1; i <= count; i++) deck.push({ id: `skill-${skill}-${i}`, kind: 'skill', skill, suit: null, value: 0 });
    }
    return deck;
  }

  /** 원정 길: 적의 수는 길 목록에서 무작위 (length 로 정할 수도 있음). 같은 단계에서는 되도록 다른 적과 다른 속성이 나온다 */
  function buildEnemies(state, config, setup, length) {
    const lengths = Object.keys(config.paths);
    const n = length || lengths[Math.floor(rand(state) * lengths.length)];
    const scale = config.scale[n];
    const bags = {}; const seen = {};
    const enemies = [];
    for (const id of config.paths[n] || fail('없는 길이입니다.')) {
      if (id === 'rest') { enemies[enemies.length - 1].rest = true; continue; }
      const tier = config.tiers[id];
      if (!bags[id] || !bags[id].length) bags[id] = shuffle(state, tier.foes.slice());
      const foe = bags[id].pop();
      const { name, suits } = config.foes[foe];
      const list = shuffle(state, Object.keys(suits || config.suits));
      const suit = list.reduce((best, s) => ((seen[s] || 0) < (seen[best] || 0) ? s : best)); // 덜 나온 속성부터
      seen[suit] = (seen[suit] || 0) + 1;
      const maxHp = Math.round(setup.hp[id] * scale.hp);
      enemies.push({
        id: `${enemies.length}-${foe}`, tier: id, tierName: tier.name, foe, suit,
        art: suits ? `${foe}-${suit}` : foe, // 그림은 처음 속성 그대로 (주술사가 속성을 바꿔도 모습은 같다)
        name: suits ? `${suits[suit]} ${name}` : name,
        maxHp, hp: maxHp, baseAtk: Math.round(setup.atk[id] * scale.atk), value: tier.value,
        weakened: 0,      // 약화로 줄인 공격력
        outcome: null,    // null | 'defeated' | 'recruited'
        prank: null,      // 붙어 있는 장난꾸러기 (config.pranks.list)
        rest: false,      // 이 적 다음에 쉼터가 있는지
      });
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
        draw: config.effects.draw.amount, weaken: config.effects.weaken.amount, teamShare: config.teamShare, reviveDraw: config.reviveDraw,
        jobs: copy(config.jobs), skills: Object.keys(config.skills), restToken: config.rest.token,
      },
      players: [], deck: [], discard: [], played: [],
      enemies: [], enemyIndex: 0,
      turn: 0, phase: 'play', crisis: null, passStreak: 0,
      extra: 0,            // 연격: 이번 차례에 더 낼 수 있는 횟수
      combo: false,        // 연격으로 이어서 내는 중
      free: false,         // 별빛: 이번 차례는 반격 없이 다음 사람에게 넘어간다
      taunted: false,      // 도발: 이번 반격을 받을 사람을 고른다
      back: null,          // 도발로 남이 막는 중이면, 원래 차례였던 사람
      blocked: 0,          // 합체 방어로 이번 반격에서 이미 막아 낸 만큼
      assisted: [],        // 이번 차례에 동료 카드를 이미 보탠 사람
      reviveTokens: config.reviveTokens,
      teamTokens: config.teamTokens,
      team: null,          // 합체 준비 중: { block 방어면 참, need: [낼 사람], cards: { 사람: 카드 id } }
      rest: null,          // 쉼터: { picks: { 사람: 고른 것 } }
      stolen: null,        // 이번 차례에 도둑맞은 카드 { player, card }
      result: null,        // null | 'win' | 'lose'
      stats: { turns: 0, damage: 0, recruited: 0, passes: 0 },
    };
    state.enemies = buildEnemies(state, config, setup, opt.length);
    state.deck = shuffle(state, buildDeck(state, config, setup)); // deck[0]이 맨 위
    // 직업은 겹치지 않게 무작위. opt.jobs로 직접 정하거나 false로 끌 수 있음
    const jobs = opt.jobs || (opt.jobs === false ? [] : shuffle(state, Object.keys(config.jobs)));
    for (let i = 0; i < count; i++) {
      state.players.push({ name: (opt.names && opt.names[i]) || `${i + 1}번`, hand: [], job: jobs[i] || null, used: null });
    }
    for (let r = 0; r < setup.hand; r++) {
      for (const p of state.players) p.hand.push(state.deck.shift());
    }
    // 장난꾸러기는 첫 적과 지배자를 뺀 적에게
    const kinds = shuffle(state, Object.keys(config.pranks.list));
    shuffle(state, state.enemies.slice(1, -1)).slice(0, config.pranks.count).forEach((e, i) => { e.prank = kinds[i % kinds.length]; });
    state.turn = opt.first === undefined ? Math.floor(rand(state) * count) : opt.first;
    return state;
  }

  // ---------- 조회 ----------
  const suitsOf = (state) => Object.keys(state.rules.beats);
  const enemyOf = (state) => state.enemies[state.enemyIndex];
  const attackOf = (enemy) => Math.max(0, enemy.baseAtk - enemy.weakened);
  /** 지금 차례에 실제로 들어올 반격 */
  const counterOf = (state) => Math.max(0, attackOf(enemyOf(state)) - state.blocked);
  const canPass = (state) => state.phase === 'play' && (state.combo || state.passStreak < state.players.length - 1);

  const isPlain = (card) => card.kind === 'normal' || card.kind === 'enemy'; // 일반 카드 (포섭한 적도 일반 카드)
  const usable = (card) => card.kind !== 'ally';                 // 자기 차례에 쓸 수 있는 카드
  const isSkill = (card) => card.kind === 'skill';
  const SOLO = ['wild'];                                         // 혼자 낼 수 있는 스킬. 나머지는 다른 카드에 얹어야 한다
  const starter = (card) => usable(card) && (!isSkill(card) || SOLO.includes(card.skill)); // 이 카드만으로도 낼 수 있는지
  const isStar = (card) => card.skill === 'wild';                 // 별빛: 막을 때 내면 공격을 모두 막는다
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
  /** 카드 한 장에 곱하는 배율. rainbow: 무지개와 함께 내서 무조건 유리 */
  function multiplier(state, player, suit, rainbow) {
    const a = rainbow ? 'strong' : affinity(state, suit, enemyOf(state).suit);
    if (a === 'strong') return state.rules.affinity.strong;
    if (a === 'weak') return state.players[player].job === 'archer' ? 1 : state.rules.affinity.weak;
    return 1;
  }

  // 직접 쓰는 능력: 적이 바뀌면 다시 쓸 수 있음
  const abilityKey = (state) => enemyOf(state).id;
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

  // ---------- 합체 공격과 합체 방어 ----------
  /** 합체에 낼 수 있는 카드: 속성이 있는 카드. 동료 카드는 지금 차례인 사람과, 이번 차례에 이미 보탠 사람은 못 낸다 */
  const teamCard = (state, player, card) => !!card.suit && (usable(card) || (player !== state.turn && !state.assisted.includes(player)));
  const teamNeed = (state) => state.players.map((_, i) => i).filter((i) => state.players[i].hand.some((c) => teamCard(state, i, c)));
  function canTeam(state) {
    if (!['play', 'defend'].includes(state.phase) || !state.teamTokens) return false;
    const need = teamNeed(state);
    if (state.phase === 'defend') return need.some((i) => i !== state.turn); // 막을 때는 손이 빈 사람도 동료들에게 부탁할 수 있다
    return need.length > 1 && need.includes(state.turn);
  }
  const teamReady = (state) => state.phase === 'team' && state.team.need.every((i) => state.team.cards[i]);
  /** 합체 공격 피해: 카드마다 상성을 계산하고, 동료들의 피해는 절반. 직업 능력과 추가 효과는 없음. picks: [{ player, card }] */
  const teamDamagePart = (state, { player, card }) => card.value * (state.rules.affinity[affinity(state, card.suit, enemyOf(state).suit)] || 1) * (player === state.turn ? 1 : state.rules.teamShare);
  const teamDamage = (state, picks) => Math.ceil(picks.reduce((n, pick) => n + teamDamagePart(state, pick), 0));
  /** 합체 방어로 막는 양: 상성 없이 숫자 그대로, 동료들은 절반 */
  const teamBlockPart = (state, { player, card }) => card.value * (player === state.turn ? 1 : state.rules.teamShare);
  const teamBlock = (state, picks) => Math.ceil(picks.reduce((n, pick) => n + teamBlockPart(state, pick), 0));

  /** 이 카드들을 함께 낼 수 있으면 null, 아니면 이유 */
  function playError(state, cards) {
    if (!cards.length) return '낼 카드를 고르세요.';
    if (!cards.every(usable)) return '동료 카드는 다른 사람 차례에만 쓸 수 있어요.';
    const main = cards.filter((c) => !isSkill(c)); // 스킬 카드 1장은 다른 카드에 얹어서 낼 수 있다
    if (cards.length - main.length > 1) return '스킬 카드는 한 번에 한 장만 낼 수 있어요.';
    if (main.some((c) => c.value !== main[0].value)) return '같은 숫자끼리만 함께 낼 수 있어요.';
    if (!main.length && !starter(cards[0])) return '이 스킬 카드는 다른 카드와 함께 내야 해요.';
    return null;
  }

  /** 지금 보탤 수 있는 동료 카드 목록: [{ player, card }]. 낼 때와 막을 때 모두, 한 사람이 한 차례에 1장 */
  const assistCard = (state, card) => card.kind === 'ally' && (state.phase === 'play' || (state.phase === 'defend' && !ATTACK_ONLY.includes(card.effect)));
  function assistOptions(state) {
    if (state.phase !== 'play' && state.phase !== 'defend') return [];
    return state.players.flatMap((p, player) => (player === state.turn || state.assisted.includes(player) ? []
      : p.hand.filter((c) => assistCard(state, c)).map((card) => ({ player, card }))));
  }
  // value: 숫자 카드의 값, times: 효과가 일어나는 횟수 (음유시인까지 계산)
  function readAssists(state, list) {
    const seen = new Set(state.assisted);
    return (list || []).map(({ player, card: id }) => {
      if (player === state.turn || !state.players[player] || seen.has(player)) fail('동료 카드는 한 사람이 한 차례에 한 장만 보탤 수 있어요.');
      seen.add(player);
      const card = state.players[player].hand.find((c) => c.id === id);
      if (!card || !assistCard(state, card)) fail('지금 보탤 수 있는 동료 카드가 아니에요.');
      const bard = jobRule(state, player, 'bard') || { bonus: 0, times: 1 };
      return { player, card, value: card.suit ? card.value + bard.bonus : 0, times: bard.times };
    });
  }

  function pick(hand, ids) {
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) fail('카드를 잘못 골랐어요.');
    return ids.map((id) => hand.find((c) => c.id === id) || fail('손에 없는 카드예요.'));
  }

  function preview(state, ids, options) {
    const { suit, assists } = options || {};
    const me = state.turn;
    const all = pick(state.players[me].hand, ids);
    const error = playError(state, all);
    if (error) return { error };
    const cards = all.filter((c) => !isSkill(c));
    const { skill } = all.find(isSkill) || { skill: null };
    if (!cards.length) return { skill };
    const enemy = enemyOf(state);
    const helpers = readAssists(state, assists);

    // 피해: 카드마다 상성 배율을 먼저 곱하고, 그다음 모두 더하고, 마지막에 올림. parts 는 카드마다의 몫
    const rainbow = skill === 'rainbow';
    const smith = (jobRule(state, me, 'smith') || { bonus: 0 }).bonus;
    const hunter = (jobRule(state, me, 'hunter') || { bonus: 0 }).bonus;
    const parts = {};
    for (const c of cards) parts[c.id] = c.value * multiplier(state, me, suit || c.suit, rainbow) + (isPlain(c) ? smith : 0);
    for (const h of helpers) if (h.card.suit) parts[h.card.id] = h.value * multiplier(state, h.player, h.card.suit, rainbow);
    let power = Object.values(parts).reduce((n, x) => n + x, 0);
    if (rainbow || cards.some((c) => affinity(state, suit || c.suit, enemy.suit) === 'strong')) power += hunter;

    const damage = Math.ceil(power);
    const hpAfter = enemy.hp - damage;
    const over = (jobRule(state, me, 'rogue') || { over: 0 }).over;
    const fx = effectPlan(state, cards, helpers);
    return { ...fx, skill, parts, damage, hpAfter, outcome: hpAfter > 0 ? null : -hpAfter <= over ? 'recruited' : 'defeated', helpers };
  }

  // 추가 효과: 효과 카드 1장마다 한 번씩. times: { 효과: 횟수 }, total: 함께 낸 카드의 합계 (회복의 크기)
  function effectPlan(state, cards, helpers) {
    const times = {};
    const add = (effect, n) => { if (effect) times[effect] = (times[effect] || 0) + n; };
    cards.forEach((c) => add(c.effect, 1));
    helpers.forEach((h) => add(h.card.effect, h.times));
    const total = sum(cards) + helpers.reduce((n, h) => n + h.value, 0);
    return {
      total, times, active: Object.keys(EFFECT).filter((e) => times[e]),
      heal: (times.heal || 0) * total,
      counter: Math.max(0, counterOf(state) - state.rules.weaken * (times.weaken || 0)),
    };
  }

  /** 막기 예상: { got 방어 합, counter 막아야 할 공격, star 별빛으로 모두 막는지, ok, active, heal, total } */
  function defensePlan(state, ids, assists) {
    const cards = pick(state.players[state.turn].hand, ids);
    if (!cards.every(usable)) fail('내 동료 카드로는 막을 수 없어요.');
    const helpers = readAssists(state, assists);
    const guard = sum(cards) + helpers.reduce((n, h) => n + h.value, 0);
    // 버린 내 카드의 추가 효과는 일어나지 않고, 동료가 보탠 효과만 일어난다
    const fx = { ...effectPlan(state, [], helpers) };
    fx.total = guard;
    if (fx.times.heal) fx.heal += fx.times.heal * sum(cards);
    const got = guard + defenseBonus(state, state.turn);
    const star = cards.some(isStar);
    return { ...fx, got, star, ok: star || got >= fx.counter, helpers };
  }

  /** 손패를 다 쓰고 동료들이 모두 도우면 막을 수 있는지 */
  function canDefend(state) {
    const mine = state.players[state.turn].hand.filter(usable);
    if (mine.some(isStar) || sum(mine) + defenseBonus(state, state.turn) >= counterOf(state)) return true;
    const ids = mine.map((c) => c.id);
    // 사람마다 쓸모 있는 카드만: 가장 큰 숫자와 약화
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
    Object.assign(state, { extra: 0, combo: false, free: false, taunted: false, back: null, blocked: 0 });
    state.assisted = [];
    state.stolen = null;
    events.push({ type: 'turn', player });
    if (enemyOf(state).prank === 'thief') steal(state, events);
    checkStuck(state, events);
  }

  // 간식 도둑: 카드가 2장 이상인 누군가의 1장을 버린 더미로
  function steal(state, events) {
    const who = state.players.map((_, i) => i).filter((i) => state.players[i].hand.length > 1);
    if (!who.length) return;
    const player = who[Math.floor(rand(state) * who.length)];
    const { hand } = state.players[player];
    const [card] = hand.splice(Math.floor(rand(state) * hand.length), 1);
    state.discard.push(card);
    state.stolen = { player, card };
    events.push({ type: 'steal', player, card });
  }

  // 낼 카드가 없고 패스도 못 하면 위기 (손패를 바꾸는 능력이 남아 있으면 아직 아님)
  function checkStuck(state, events) {
    const me = state.players[state.turn];
    if (me.hand.some(starter) || canPass(state)) return;
    if (['alchemist', 'gambler'].includes(me.job) && canUseAbility(state)) return;
    enterCrisis(state, 'stuck', events);
  }

  function enterCrisis(state, reason, events) {
    if (state.reviveTokens >= 1) {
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

  const nextPlayer = (state) => ((state.back === null ? state.turn : state.back) + 1) % state.players.length;

  // 낼 만큼 냈으니 반격 차례. 별빛이면 반격 없이 다음 차례로, 도발이면 받을 사람부터 고른다
  function counterAttack(state, events) {
    state.extra = 0;
    state.combo = false;
    if (state.free) { startTurn(state, nextPlayer(state), events); return; }
    if (state.taunted && counterOf(state) > 0) { state.phase = 'taunt'; return; }
    takeCounter(state, events);
  }
  function takeCounter(state, events) {
    const atk = counterOf(state);
    if (atk === 0) {
      events.push({ type: 'noCounter', player: state.turn });
      startTurn(state, nextPlayer(state), events);
      return;
    }
    events.push({ type: 'counter', player: state.turn, attack: atk });
    state.phase = 'defend'; // 막을 수 없는 반격이라도 일단 막아 본다 (쓰러지는 것은 defend 에서)
  }

  // 스킬 카드를 내는 순간의 동작. 새 스킬은 여기에 추가하고 config.skills 와 players.*.skills 에 장수를 적는다.
  const SKILL = {
    wild(state) { state.free = true; },
    rainbow() {}, // 피해 계산(preview)에서 모든 카드를 유리하게
    // 낸 카드가 곧바로 손으로. 부메랑 자신은 돌아오지 않는다
    boomerang(state, cards, events) {
      const back = cards.filter((c) => !isSkill(c));
      state.played = state.played.filter((c) => !back.includes(c));
      state.players[state.turn].hand.push(...back);
      events.push({ type: 'back', player: state.turn, cards: back });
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
    // 지금 차례인 사람부터 모두 한 장씩. 손패가 가득 찬 사람은 건너뛴다
    draw(state, plan, events) {
      const draws = [];
      const n = state.players.length;
      for (let i = 0; i < n * state.rules.draw * plan.times.draw && state.deck.length; i++) {
        const player = (state.turn + i) % n;
        if (state.players[player].hand.length < state.rules.handLimit) draws.push({ player, card: drawTo(state, player) });
      }
      events.push({ type: 'draw', draws });
    },
    weaken(state, plan, events) {
      const enemy = enemyOf(state);
      enemy.weakened += state.rules.weaken * plan.times.weaken;
      events.push({ type: 'weaken', attack: attackOf(enemy), left: counterOf(state) });
    },
    combo(state, plan) { state.extra += plan.times.combo; },
    taunt(state) { state.taunted = true; },
  };
  const ATTACK_ONLY = ['combo', 'taunt']; // 막을 때는 쓸모없는 효과

  // 동료들이 보탠 카드를 손에서 빼고, 이번 차례에 도왔다고 적는다
  function takeHelpers(state, helpers) {
    for (const h of helpers) {
      state.players[h.player].hand = state.players[h.player].hand.filter((c) => c !== h.card);
      state.assisted.push(h.player);
    }
    return helpers.map((h) => h.card);
  }

  function resolvePlay(state, cards, action, events) {
    const plan = preview(state, action.cards, action);
    const helpers = plan.helpers || [];
    const me = state.players[state.turn];
    me.hand = me.hand.filter((c) => !cards.includes(c));
    state.played.push(...cards, ...takeHelpers(state, helpers));
    state.passStreak = 0;
    state.stats.turns++;
    events.push({ type: 'play', player: state.turn, cards, suit: action.suit || null, assists: helpers.map(({ player, card }) => ({ player, card })), parts: plan.parts || {} });

    if (plan.skill) SKILL[plan.skill](state, cards, events);
    if (plan.damage === undefined) { counterAttack(state, events); return; } // 스킬 카드만 낸 경우
    for (const e of plan.active) EFFECT[e](state, plan, events);

    hitEnemy(state, plan.damage, plan.outcome, events);
  }

  function resolveTeam(state, events) {
    const enemy = enemyOf(state);
    const { block } = state.team;
    const picks = state.team.need.map((player) => ({ player, card: state.players[player].hand.find((c) => c.id === state.team.cards[player]) }));
    for (const { player, card } of picks) {
      state.players[player].hand = state.players[player].hand.filter((c) => c !== card);
      if (card.kind === 'ally') state.assisted.push(player); // 동료 카드는 한 사람이 한 차례에 1장
    }
    state.team = null;
    state.teamTokens--;
    if (block) { // 막은 만큼 이번 반격이 줄고, 남은 것은 평소처럼 막는다
      const amount = teamBlock(state, picks);
      state.discard.push(...picks.map((p) => p.card));
      state.blocked += amount;
      const left = counterOf(state);
      const done = left <= defenseBonus(state, state.turn);
      events.push({ type: 'wall', player: state.turn, picks, amount, left: done ? 0 : left });
      if (done) startTurn(state, nextPlayer(state), events); else state.phase = 'defend';
      return;
    }
    const damage = teamDamage(state, picks);
    state.played.push(...picks.map((p) => p.card));
    state.phase = 'play';
    state.passStreak = 0;
    state.stats.turns++;
    events.push({ type: 'strike', picks });
    hitEnemy(state, damage, damage < enemy.hp ? null : damage === enemy.hp ? 'recruited' : 'defeated', events);
  }

  // 피해를 주고, 물리쳤으면 다음 적으로, 아니면 반격
  function hitEnemy(state, damage, outcome, events) {
    const enemy = enemyOf(state);
    enemy.hp -= damage;
    state.stats.damage += damage;
    events.push({ type: 'damage', amount: damage, hp: Math.max(0, enemy.hp) });

    if (!outcome) {
      if (state.extra > 0) { // 연격: 반격받기 전에 한 번 더
        state.extra--;
        state.combo = true;
        events.push({ type: 'combo', player: state.turn });
      } else counterAttack(state, events);
      return;
    }

    // 처치: 적 앞에 쌓인 카드는 버린 더미로
    enemy.outcome = outcome;
    events.push({ type: outcome, enemy: enemy.name, value: enemy.value });
    state.discard.push(...state.played);
    state.played = [];
    if (outcome === 'recruited') state.stats.recruited++;
    if (state.enemyIndex === state.enemies.length - 1) { finish(state, 'win', events); return; }

    const card = { id: `enemy-${enemy.id}`, kind: 'enemy', suit: enemy.suit, value: enemy.value, name: enemy.name, tier: enemy.tier, art: enemy.art };
    if (outcome === 'recruited') state.deck.unshift(card);
    else state.discard.push(card);
    if (enemy.rest) { // 중간보스 다음은 쉼터
      Object.assign(state, { phase: 'rest', rest: { picks: {} }, extra: 0, combo: false, taunted: false, stolen: null });
      events.push({ type: 'shelter' });
    } else nextEnemy(state, events);
  }

  function nextEnemy(state, events) {
    state.enemyIndex++;
    events.push({ type: 'enemy', enemy: enemyOf(state).name });
    startTurn(state, state.free ? nextPlayer(state) : state.turn, events); // 같은 사람이 이어서. 별빛과 함께 물리쳤으면 다음 사람
  }

  // 뽑기 더미에서, 비었으면 버린 더미에서 무작위로 한 장. 버린 더미에서 왔으면 참
  function drawAny(state, player) {
    if (state.deck.length) { drawTo(state, player); return false; }
    state.players[player].hand.push(state.discard.splice(Math.floor(rand(state) * state.discard.length), 1)[0]);
    return true;
  }

  // 쉼터를 떠날 때: 고른 것을 한꺼번에 받고 다음 적으로. 스킬 카드는 무작위이고, 손패가 가득 차 있어도 받는다
  function leaveRest(state, events) {
    const { picks } = state.rest;
    const limit = state.rules.handLimit;
    const order = state.players.map((_, i) => (state.turn + i) % state.players.length);
    const draws = []; const gifts = [];
    let from = 0; // 버린 더미에서 온 장수
    const hungry = () => order.filter((i) => picks[i] === 'hand' && state.players[i].hand.length < limit);
    while (hungry().length && state.deck.length + state.discard.length) {
      for (const player of hungry()) {
        if (!(state.deck.length + state.discard.length)) break;
        if (drawAny(state, player)) from++;
        draws.push({ player, card: state.players[player].hand[state.players[player].hand.length - 1] });
      }
    }
    for (const player of order) {
      if (picks[player] !== 'skill') continue;
      const skill = state.rules.skills[Math.floor(rand(state) * state.rules.skills.length)];
      const card = { id: `skill-${skill}-rest${state.enemyIndex}-${player}`, kind: 'skill', skill, suit: null, value: 0 };
      state.players[player].hand.push(card);
      gifts.push({ player, card });
    }
    const tokens = order.filter((i) => picks[i] === 'token').length * state.rules.restToken;
    state.reviveTokens += tokens;
    state.rest = null;
    events.push({ type: 'rest', picks, draws, gifts, tokens, fromDiscard: from });
    nextEnemy(state, events);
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
        const skill = cards.every(isSkill);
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
        if (state.combo) events.push({ type: 'stop', player: state.turn });
        else {
          state.passStreak++;
          state.stats.turns++;
          state.stats.passes++;
          events.push({ type: 'pass', player: state.turn });
        }
        counterAttack(state, events);
        break;
      case 'defend': {
        need('defend');
        const plan = defensePlan(state, action.cards, action.assists);
        if (!plan.ok && canDefend(state)) fail('방어 값이 모자라요.'); // 막을 방법이 있으면 다시 고르기
        const cards = pick(me.hand, action.cards);
        me.hand = me.hand.filter((c) => !cards.includes(c));
        const helped = takeHelpers(state, plan.helpers);
        events.push({ type: 'defend', player: state.turn, cards, assists: plan.helpers.map(({ player, card }) => ({ player, card })), broken: !plan.ok, star: plan.star });
        for (const e of plan.active) EFFECT[e](state, plan, events);
        state.discard.push(...cards, ...helped);
        if (plan.ok) startTurn(state, nextPlayer(state), events);
        else enterCrisis(state, 'counter', events); // 온 힘을 다했지만 쓰러졌다
        break;
      }
      case 'taunt':
        need('taunt');
        if (!state.players[action.player]) fail('없는 사람이에요.');
        state.back = state.turn;
        state.turn = action.player;
        events.push({ type: 'taunt', player: action.player });
        takeCounter(state, events);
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
        let picked = 0;
        while (me.hand.length < limit && state.deck.length + state.discard.length) if (drawAny(state, state.turn)) picked++;
        const count = me.hand.length;
        // 다른 사람들도 기운을 얻는다: 다음 사람부터 한 장씩, 손패가 가득 찬 사람은 빼고. 원정대에 성직자가 있으면 더 많이
        const each = state.players.some((p) => p.job === 'cleric') ? state.rules.jobs.cleric.draw : state.rules.reviveDraw;
        const draws = [];
        for (let i = 0; i < each * (state.players.length - 1) && state.deck.length + state.discard.length; i++) {
          const player = (state.turn + 1 + (i % (state.players.length - 1))) % state.players.length;
          const { hand } = state.players[player];
          if (hand.length >= limit) continue;
          if (drawAny(state, player)) picked++;
          draws.push({ player, card: hand[hand.length - 1] });
        }
        events.push({ type: 'revive', player: state.turn, count, draws, fromDiscard: picked });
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
      case 'team':
        if (!canTeam(state)) fail('지금은 합체할 수 없어요.');
        state.team = { block: state.phase === 'defend', need: teamNeed(state), cards: {} };
        state.phase = 'team';
        events.push({ type: 'team', player: state.turn, block: state.team.block });
        break;
      case 'join': {
        need('team');
        if (!state.team.need.includes(action.player)) fail('낼 수 있는 카드가 없어요.');
        if (action.card === null) { delete state.team.cards[action.player]; break; }
        const [card] = pick(state.players[action.player].hand, [action.card]);
        if (!teamCard(state, action.player, card)) fail('속성이 있는 카드만 낼 수 있어요.');
        state.team.cards[action.player] = card.id;
        break;
      }
      case 'cancel':
        need('team');
        state.phase = state.team.block ? 'defend' : 'play';
        state.team = null;
        break;
      case 'strike':
        if (!teamReady(state)) fail('아직 고르지 않은 사람이 있어요.');
        resolveTeam(state, events);
        break;
      case 'rest': {
        need('rest');
        const { player, pick: choice } = action;
        const who = state.players[player] || fail('없는 사람이에요.');
        if (choice === null) { delete state.rest.picks[player]; break; }
        if (choice === 'hand' ? who.hand.length >= state.rules.handLimit : !['skill', 'token'].includes(choice)) fail('지금은 고를 수 없어요.');
        state.rest.picks[player] = choice;
        if (Object.keys(state.rest.picks).length === state.players.length) leaveRest(state, events);
        break;
      }
      default: fail('알 수 없는 행동이에요.');
    }
    return { state, events };
  }

  const api = {
    SCHEMA, createGame, apply, preview, defensePlan, canDefend, playError, assistOptions, assistCard, isSkill, canPass, canUseAbility, canReceive, abilityReady,
    affinity, defenseBonus, guardValue, isStar, usable, scouted, canTeam, teamCard, teamReady, teamDamage, teamDamagePart, teamBlock, teamBlockPart, suitsOf, enemyOf, attackOf, counterOf, sum,
  };
  root.SE_ENGINE = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
