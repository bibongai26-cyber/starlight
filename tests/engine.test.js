// 실행: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const CONFIG = require('../js/config.js');
const E = require('../js/engine.js');

const c = (suit, value) => ({ id: `n-${suit}-${value}`, kind: 'normal', suit, value });   // 일반
const s = (suit, value, effect) => ({ id: `s-${suit}-${value}`, kind: 'special', suit, value, effect });  // 특수
const ally = (suit, value = 1) => ({ id: `a-${suit}`, kind: 'ally', suit, value });                       // 동료 숫자
const aid = (effect) => ({ id: `aid-${effect}`, kind: 'ally', suit: null, value: 0, effect });            // 동료 효과
const wild = (n = 1) => ({ id: `wild-${n}`, kind: 'skill', skill: 'wild', suit: null, value: 0 });
const skill = (name) => ({ id: name, kind: 'skill', skill: name, suit: null, value: 0 });
const many = (suit, ...values) => values.map((v) => c(suit, v));

// 규칙 검사용 고정 수치 (config.js의 밸런스를 바꿔도 규칙 검사는 그대로)
const RULES = JSON.parse(JSON.stringify(CONFIG));
const each = (weak, strong, ruler) => ({ wanderer: weak, invader: strong, fallen: strong, ascendant: strong, ruler });
RULES.players[4] = { hand: 5, skills: { wild: 2, rainbow: 1, boomerang: 1 }, hp: each(15, 22, 35), atk: each(7, 11, 14) };
RULES.tiers.invader.value = 15; RULES.reviveTokens = 1; RULES.rest.token = 0.5;
RULES.paths = { 7: ['wanderer', 'wanderer', 'wanderer', 'invader', 'fallen', 'rest', 'ascendant', 'ruler'] }; RULES.scale = { 7: { hp: 1, atk: 1 } };
Object.assign(RULES.jobs.knight, { bonus: 2 }); Object.assign(RULES.jobs.guardian, { bonus: 1 });
Object.assign(RULES.jobs.alchemist, { draw: 2 }); Object.assign(RULES.jobs.smith, { bonus: 2 }); Object.assign(RULES.jobs.bard, { bonus: 2, times: 2 }); Object.assign(RULES.effects.weaken, { amount: 3 }); Object.assign(RULES.effects.draw, { amount: 1 }); RULES.teamShare = 0.5; RULES.teamTokens = 2; RULES.reviveDraw = 1; Object.assign(RULES.jobs.hunter, { bonus: 3 });

// 원하는 상황을 만든다: 0번 차례, 적 속성 지정
function setup({ hands, suit = 'fire', deck = [], discard = [], hp, enemyIndex = 0, tokens = 1, jobs = false } = {}) {
  const g = E.createGame(RULES, { players: 4, seed: 1, first: 0, jobs });
  g.players.forEach((p, i) => { p.hand = (hands && hands[i]) || []; });
  g.deck = deck; g.discard = discard; g.enemyIndex = enemyIndex; g.reviveTokens = tokens;
  g.enemies.forEach((x) => { x.prank = null; });
  const e = g.enemies[enemyIndex];
  e.suit = suit; if (hp) e.hp = hp;
  return g;
}
const ids = (cards) => cards.map((x) => x.id);
const play = (g, cards, extra) => E.apply(g, { type: 'play', cards: ids([].concat(cards)), ...extra }).state;
const damage = (g, cards, extra) => E.preview(g, ids([].concat(cards)), extra).damage;
const JOB = (job) => [job, null, null, null];
const foe = (g) => E.enemyOf(g);
/** 낼 수 있는 카드를 다 내고도 못 막아 쓰러지기 */
const fall = (g) => { assert.equal(g.phase, 'defend'); assert.equal(E.canDefend(g), false); return E.apply(g, { type: 'defend', cards: ids(g.players[g.turn].hand.filter(E.usable)) }).state; };

test('준비: 카드 수, 손패, 적 구성', () => {
  const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const { normal, special, ally: help } = CONFIG.deck;
  for (const n of [3, 4, 5]) {
    const g = E.createGame(CONFIG, { players: n, seed: 7 });
    const all = [...g.deck, ...g.players.flatMap((p) => p.hand)];
    assert.equal(all.length, (normal.length + special.values.length) * 5 + total(help.normal) + total(help.effects) + total(CONFIG.players[n].skills));
    for (const e of Object.keys(CONFIG.effects)) assert.equal(all.filter((x) => x.kind === 'special' && x.effect === e).length, special.effects[e]);
    for (const k of Object.keys(CONFIG.skills)) assert.equal(all.filter((x) => x.skill === k).length, CONFIG.players[n].skills[k]);
    assert.ok(all.filter((x) => x.kind === 'normal').every((x) => !x.effect));
    assert.ok(all.filter((x) => x.kind === 'ally').every((x) => (x.effect ? x.value === 0 && !x.suit : x.value >= 1 && x.value <= 3 && x.suit)));
    assert.equal(new Set(ids(all)).size, all.length);
    g.players.forEach((p) => assert.equal(p.hand.length, CONFIG.players[n].hand));
  }
});

test('추가 효과의 비율: 도발 ≥ 약화 = 보급 ≥ 연격 >> 회복 (특수 카드만 세도, 동료 카드까지 더해도)', () => {
  const { special, ally: help } = CONFIG.deck;
  const total = Object.fromEntries(Object.keys(CONFIG.effects).map((e) => [e, special.effects[e] + (help.effects[e] || 0)]));
  for (const n of [special.effects, total]) {
    assert.ok(n.taunt >= n.weaken); assert.equal(n.weaken, n.draw); assert.ok(n.draw >= n.combo); assert.ok(n.combo >= n.heal * 3); assert.ok(n.heal > 0);
  }
});

test('원정 길: 적은 5~10명이 고르게, 길이에 맞는 중간보스와 쉼터', () => {
  const count = {}; const art = new Set();
  const fs = require('node:fs'); const path = require('node:path');
  for (let seed = 0; seed < 1200; seed++) {
    const { enemies } = E.createGame(CONFIG, { players: 3 + (seed % 3), seed });
    const n = enemies.length; count[n] = (count[n] || 0) + 1;
    const mid = n < 7 ? 0 : n < 9 ? 1 : 2;
    assert.equal(enemies.filter((e) => e.tier === 'fallen').length, mid); assert.equal(enemies.filter((e) => e.rest).length, mid);
    assert.ok(enemies.every((e) => e.rest === (e.tier === 'fallen')), '쉼터는 중간보스 바로 다음');
    assert.equal(enemies[0].tier, 'wanderer'); assert.equal(enemies.at(-1).tier, 'ruler'); assert.equal(enemies.filter((e) => e.tier === 'ruler').length, 1);
    for (const e of enemies) {
      const { name, suits } = CONFIG.foes[e.foe];
      assert.ok(CONFIG.tiers[e.tier].foes.includes(e.foe)); assert.equal(e.tierName, CONFIG.tiers[e.tier].name);
      if (e.tier === 'ruler') assert.equal(e.name, name);
      else { assert.ok(suits[e.suit], `${e.foe} ${e.suit}`); assert.equal(e.name, `${suits[e.suit]} ${name}`); }
      art.add(e.art);
    }
  }
  assert.deepEqual(Object.keys(count).map(Number), [5, 6, 7, 8, 9, 10]);
  for (const k of Object.values(count)) assert.ok(k > 140, JSON.stringify(count));
  const files = fs.readdirSync(path.join(__dirname, '../img/foes')).map((f) => f.replace('.webp', '')).sort();
  assert.deepEqual([...art].sort(), files, '적마다 그림이 있고, 남는 그림이 없음');
});

test('적마다 속성은 2~3개, 수식어는 모두 다르고, 세기는 지배자 > 타락자 > 초월자 > 침략자 > 방황자', () => {
  const words = Object.values(CONFIG.foes).flatMap((f) => Object.values(f.suits || {}));
  assert.equal(new Set(words).size, words.length);
  for (const f of Object.values(CONFIG.foes)) if (f.suits) assert.ok([2, 3].includes(Object.keys(f.suits).length));
  for (const n of [3, 4, 5]) for (const key of ['hp', 'atk']) {
    const v = ['ruler', 'fallen', 'ascendant', 'invader', 'wanderer'].map((t) => CONFIG.players[n][key][t]);
    assert.deepEqual(v, v.slice().sort((a, b) => b - a)); assert.equal(new Set(v).size, 5);
  }
});

test('쉼터: 모두 고르면 한꺼번에 받고 다음 적으로', () => {
  const hands = [[c('earth', 9), c('fire', 2)], many('wind', 2, 3, 4, 5, 6), [c('water', 5)], [c('water', 6)]];
  const g = play(setup({ hands, hp: 5, enemyIndex: 4, tokens: 0, deck: many('electric', 2, 3, 4, 5, 6, 7, 8, 9) }), c('earth', 9));
  assert.equal(g.phase, 'rest'); assert.equal(g.enemyIndex, 4);
  const pick = (x, player, what) => E.apply(x, { type: 'rest', player, pick: what }).state;
  assert.throws(() => pick(g, 1, 'hand'), '가득 찬 사람은 채울 게 없음'); assert.throws(() => pick(g, 0, 'gold')); assert.throws(() => pick(g, 9, 'token'));
  let r = pick(pick(pick(g, 0, 'token'), 0, null), 0, 'hand'); // 거두고 바꾸기
  assert.throws(() => pick(r, 1, 'wild'), '무슨 스킬인지는 고를 수 없음');
  r = pick(pick(r, 1, 'skill'), 2, 'token'); assert.equal(r.phase, 'rest'); assert.equal(r.reviveTokens, 0);
  r = pick(r, 3, 'token');
  assert.equal(r.phase, 'play'); assert.equal(r.turn, 0); assert.equal(r.enemyIndex, 5); assert.equal(r.rest, null);
  assert.equal(r.reviveTokens, 1, '둘이 골라야 1개');
  assert.deepEqual(r.players.map((p) => p.hand.length), [5, 6, 1, 1], '스킬 카드는 손패가 가득 차 있어도 받음');
  assert.ok(CONFIG.skills[r.players[1].hand.at(-1).skill]);
});

test('쉼터의 스킬 카드는 세 가지가 고르게 나옴', () => {
  const seen = {};
  for (let rng = 0; rng < 300; rng++) {
    let g = play(setup({ hands: [[c('earth', 9)], [], [], []], hp: 5, enemyIndex: 4 }), c('earth', 9)); g.rng = rng * 99991;
    for (const player of [0, 1, 2, 3]) g = E.apply(g, { type: 'rest', player, pick: 'skill' }).state;
    for (const p of g.players) { const k = p.hand.at(-1).skill; seen[k] = (seen[k] || 0) + 1; }
  }
  assert.deepEqual(Object.keys(seen).sort(), Object.keys(CONFIG.skills).sort()); for (const n of Object.values(seen)) assert.ok(n > 330, JSON.stringify(seen));
});

test('쉼터: 뽑기 더미가 모자라면 버린 더미에서, 토큰 반 개로는 부활 불가', () => {
  const hands = [[c('earth', 9)], [c('water', 5)], [c('water', 6)], [c('water', 7)]];
  let g = play(setup({ hands, hp: 5, enemyIndex: 4, tokens: 0, deck: many('electric', 2, 3), discard: many('fire', 2, 3, 4, 5, 6, 7) }), c('earth', 9));
  const total = g.discard.length + g.deck.length;
  ['hand', 'token', 'skill', 'skill'].forEach((x, player) => { g = E.apply(g, { type: 'rest', player, pick: x }).state; });
  assert.equal(g.players[0].hand.length, 5); assert.equal(g.deck.length + g.discard.length, total - 5); assert.equal(g.reviveTokens, 0.5);
  foe(g).prank = null; foe(g).baseAtk = 99; foe(g).hp = 99;
  assert.equal(fall(play(g, g.players[0].hand.slice(0, 1))).result, 'lose');
});

test('별빛과 함께 중간보스를 물리치면, 쉼터 뒤에 다음 사람 차례', () => {
  let g = play(setup({ hands: [[c('earth', 9), wild()], [], [], []], hp: 5, enemyIndex: 4 }), [c('earth', 9), wild()]);
  assert.equal(g.phase, 'rest');
  for (const player of [0, 1, 2, 3]) g = E.apply(g, { type: 'rest', player, pick: 'token' }).state;
  assert.equal(g.phase, 'play'); assert.equal(g.turn, 1); assert.equal(g.reviveTokens, 3);
});

test('막을 수 없는 반격: 바로 쓰러지지 않고, 동료의 도움까지 받아 막아 본 뒤에 쓰러짐', () => {
  const g = play(setup({ hands: [[c('earth', 2), c('fire', 3)], [ally('water', 2)], [], []] }), c('earth', 2)); // 공격 7, 모두 모아도 5
  assert.equal(g.phase, 'defend'); assert.equal(E.canDefend(g), false); assert.equal(E.assistOptions(g).length, 1);
  const { state, events } = E.apply(g, { type: 'defend', cards: ['n-fire-3'], assists: [{ player: 1, card: 'a-water' }] });
  assert.deepEqual(events.map((e) => e.type), ['defend', 'crisis']); assert.equal(events[0].broken, true);
  assert.equal(state.phase, 'crisis'); assert.deepEqual(ids(state.discard), ['n-fire-3', 'a-water']);
  const ok = play(setup({ hands: [[c('earth', 2), c('fire', 8)]] }), c('earth', 2));
  assert.throws(() => E.apply(ok, { type: 'defend', cards: [] }), '막을 방법이 있으면 다시 고르기');
  assert.equal(E.apply(ok, { type: 'defend', cards: ['n-fire-8'] }).events[0].broken, false);
});

test('같은 시드는 같은 판', () => {
  assert.deepEqual(E.createGame(CONFIG, { seed: 5 }), E.createGame(CONFIG, { seed: 5 }));
});

test('특수 카드의 효과는 속성과 별개이고 판마다 달라짐', () => {
  const pairs = new Set();
  for (let seed = 0; seed < 40; seed++) {
    const g = E.createGame(CONFIG, { seed });
    [...g.deck, ...g.players.flatMap((p) => p.hand)].filter((x) => x.kind === 'special').forEach((x) => pairs.add(`${x.suit}-${x.effect}`));
  }
  assert.equal(pairs.size, 5 * Object.keys(CONFIG.effects).length);
});

test('상성: 물 > 불 > 바람 > 땅 > 전기 > 물', () => {
  const g = setup();
  for (const [a, b] of [['water', 'fire'], ['fire', 'wind'], ['wind', 'earth'], ['earth', 'electric'], ['electric', 'water']]) {
    assert.equal(E.affinity(g, a, b), 'strong'); assert.equal(E.affinity(g, b, a), 'weak'); assert.equal(E.affinity(g, a, a), null);
  }
  assert.equal(E.affinity(g, 'water', 'wind'), null);
});

test('상성 피해: 유리 1.5배, 불리 0.5배, 그 외 1배, 소수점 올림', () => {
  const hands = [[c('water', 8), c('wind', 8), c('fire', 8), c('earth', 8), c('water', 5)]];
  const g = setup({ hands, suit: 'fire' });
  assert.equal(damage(g, c('water', 8)), 12); assert.equal(damage(g, c('wind', 8)), 4);
  assert.equal(damage(g, c('fire', 8)), 8); assert.equal(damage(g, c('earth', 8)), 8);
  assert.equal(damage(g, c('water', 5)), 8, '7.5 → 8');
  assert.equal(damage(g, [c('water', 8), c('wind', 8)]), 16, '카드마다 따로 계산: 12 + 4');
});

test('함께 낼 수 있는 조합: 같은 숫자면 종류와 속성에 상관없이', () => {
  const g = setup();
  const ok = (...x) => assert.equal(E.playError(g, x), null);
  const no = (...x) => assert.ok(E.playError(g, x));
  ok(c('fire', 9)); ok(wild()); ok(s('fire', 5, 'heal'), c('wind', 5)); ok(c('fire', 9), s('fire', 9, 'draw'), c('wind', 9), c('earth', 9));
  ok(c('fire', 10), c('water', 10), c('wind', 10), s('earth', 10, 'combo'));
  ok(wild(), c('fire', 2)); ok(c('fire', 9), wild(), c('wind', 9)); no(wild(), c('fire', 3), c('wind', 4)); // 별빛은 다른 카드와 함께
  ok(c('fire', 10), { id: 'e', kind: 'enemy', suit: 'wind', value: 10 });
  no(); no(c('fire', 3), c('wind', 4)); no(wild(1), wild(2)); no(wild(1), wild(2), c('fire', 2)); no(ally('fire')); no(ally('fire'), c('wind', 1));
  no(aid('heal'));
});

test('일반 카드는 추가 효과가 없고, 특수 카드의 피해는 숫자와 상성만', () => {
  const p = E.preview(setup({ hands: [[c('fire', 5)]], suit: 'electric' }), ['n-fire-5']);
  assert.equal(p.damage, 5); assert.deepEqual(p.active, []);
  const q = E.preview(setup({ hands: [[s('fire', 5, 'weaken')]], suit: 'fire' }), ['s-fire-5']);
  assert.equal(q.damage, 5); assert.deepEqual(q.active, ['weaken'], '적과 같은 속성이어도 효과가 통함');
});

test('회복은 낸 카드의 합계만큼', () => {
  const discard = many('earth', 2, 3, 4, 5, 6, 7, 8, 9, 10).concat(many('wind', 2, 3, 4));
  const r = play(setup({ hands: [[c('earth', 5), s('fire', 5, 'heal'), c('earth', 10)]], suit: 'wind', discard, enemyIndex: 3, deck: [c('fire', 2)] }), [c('earth', 5), s('fire', 5, 'heal')]);
  assert.equal(r.deck.length, 11); assert.equal(r.discard.length, 2);
  assert.equal(r.deck[0].id, 'n-fire-2', '회복한 카드는 더미 아래로');
});

test('회복이 보급보다 먼저', () => {
  const pair = [s('water', 2, 'heal'), s('earth', 2, 'draw')];
  const r = play(setup({ hands: [[...pair, c('fire', 10)]], suit: 'electric', discard: many('fire', 3, 4, 6, 7) }), pair);
  assert.deepEqual(r.players.map((p) => p.hand.length), [2, 1, 1, 1]);
});

test('보급: 모두 한 장씩, 가득 찬 사람은 건너뛰고, 두 장을 함께 내면 두 번', () => {
  const deck = many('fire', 2, 3, 4, 5, 6, 7, 8, 9, 10);
  const hands = [[s('wind', 4, 'draw'), s('earth', 4, 'draw'), c('water', 10)], many('earth', 2, 3, 4, 5, 6), [], []];
  const r = play(setup({ hands, suit: 'electric', deck }), s('wind', 4, 'draw'));
  assert.deepEqual(r.players.map((p) => p.hand.length), [3, 5, 1, 1]);
  assert.equal(r.deck.length, 6); assert.equal(r.players[2].hand[0].id, 'n-fire-3');
  assert.deepEqual(play(setup({ hands, suit: 'fire', hp: 30, deck }), [hands[0][0], hands[0][1]]).players.map((p) => p.hand.length), [3, 5, 2, 2]);
});

test('약화: 숫자와 상관없이 공격력 -3, 누적되고 0이면 반격 없음', () => {
  let g = setup({ hands: [[s('water', 4, 'weaken'), s('wind', 4, 'weaken'), c('fire', 4)], [s('earth', 3, 'weaken')]], suit: 'fire' });
  assert.equal(E.preview(g, ['s-water-4', 's-wind-4']).counter, 1, '두 장이면 -6');
  g = play(g, s('water', 4, 'weaken'));
  assert.equal(E.counterOf(g), 4); assert.equal(g.phase, 'defend');
  g = E.apply(g, { type: 'defend', cards: ['n-fire-4'] }).state;
  foe(g).baseAtk = 6; g = play(g, s('earth', 3));
  assert.equal(E.attackOf(foe(g)), 0); assert.equal(g.phase, 'play'); assert.equal(g.turn, 2);
});

test('연격: 반격 전에 한 번 더 내고, 그만 내면 반격', () => {
  const hands = [[s('earth', 4, 'combo'), c('earth', 3), c('earth', 8), c('fire', 9)], [aid('combo')], [], []];
  let g = play(setup({ hands, suit: 'earth', hp: 40 }), s('earth', 4));
  assert.equal(g.phase, 'play'); assert.equal(g.turn, 0); assert.equal(g.combo, true); assert.equal(foe(g).hp, 36);
  const stop = E.apply(g, { type: 'pass' }).state; // 그만 내기는 패스로 세지 않음
  assert.equal(stop.phase, 'defend'); assert.equal(stop.passStreak, 0); assert.equal(stop.stats.passes, 0); assert.equal(stop.combo, false);
  g = play(g, c('earth', 3), { assists: [{ player: 1, card: 'aid-combo' }] }); // 동료의 연격으로 또 한 번
  assert.equal(g.combo, true); assert.equal(g.phase, 'play');
  g = play(g, c('earth', 8));
  assert.equal(g.phase, 'defend'); assert.equal(foe(g).hp, 25);
  const kill = play(setup({ hands: [[s('earth', 4, 'combo'), c('fire', 2)]], suit: 'earth', hp: 3 }), s('earth', 4));
  assert.equal(kill.enemyIndex, 1); assert.equal(kill.combo, false); assert.equal(kill.extra, 0);
});

test('도발: 고른 사람이 막고, 다음 차례는 원래 차례의 다음 사람', () => {
  const hands = [[s('earth', 4, 'taunt'), ally('wind', 3)], [], [c('fire', 9), c('fire', 2)], []];
  const g = play(setup({ hands, suit: 'earth', hp: 40 }), s('earth', 4));
  assert.equal(g.phase, 'taunt');
  let r = E.apply(g, { type: 'taunt', player: 2 }).state;
  assert.equal(r.phase, 'defend'); assert.equal(r.turn, 2); assert.equal(r.back, 0);
  assert.deepEqual(E.assistOptions(r).map((h) => h.player), [0], '떠넘긴 사람도 동료 카드로 도울 수 있음');
  r = E.apply(r, { type: 'defend', cards: ['n-fire-9'] }).state;
  assert.equal(r.turn, 1); assert.equal(r.back, null);
  const lost = fall(E.apply(g, { type: 'taunt', player: 3 }).state); // 못 막는 사람을 고르면 쓰러지고, 부활한 뒤에도 순서는 같음
  assert.equal(lost.phase, 'crisis'); assert.equal(E.apply(lost, { type: 'revive' }).state.turn, 1);
  assert.throws(() => E.apply(g, { type: 'taunt', player: 9 }));
  const quiet = setup({ hands, suit: 'earth', hp: 40 }); foe(quiet).baseAtk = 0;
  assert.equal(play(quiet, s('earth', 4)).phase, 'play', '반격이 없으면 고를 일도 없음');
});

test('연격과 도발을 함께: 다 낸 뒤에 받을 사람을 고름', () => {
  let g = play(setup({ hands: [[s('earth', 4, 'taunt'), s('fire', 4, 'combo'), c('earth', 2)], [c('fire', 9)]], suit: 'earth', hp: 40 }), [s('earth', 4), s('fire', 4)]);
  assert.equal(g.phase, 'play'); assert.equal(g.combo, true);
  g = play(g, c('earth', 2)); assert.equal(g.phase, 'taunt');
});

test('별빛: 반격 없이 바로 다음 차례', () => {
  let g = play(setup({ hands: [[wild(), c('fire', 2)], [], [], [c('earth', 2)]] }), wild());
  assert.equal(g.phase, 'play'); assert.equal(foe(g).hp, 15); assert.equal(g.turn, 1); assert.equal(g.free, false);
});

test('별빛과 다른 카드를 함께: 피해와 효과는 그대로, 반격 없이 바로 다음 차례', () => {
  const hands = [[wild(), c('earth', 10), s('earth', 4, 'weaken'), s('fire', 4, 'combo'), c('fire', 2)], [ally('earth', 3)], [], []];
  const g = setup({ hands, hp: 30 });
  const p = E.preview(g, ['wild-1', 'n-earth-10']); assert.equal(p.damage, 10); assert.equal(p.skill, 'wild');
  let r = play(g, [wild(), c('earth', 10)], { assists: [{ player: 1, card: 'a-earth' }] });
  assert.equal(foe(r).hp, 17); assert.equal(r.phase, 'play'); assert.equal(r.turn, 1); assert.equal(r.players[0].hand.length, 3);
  r = play(g, [s('earth', 4), wild(), s('fire', 4)]); // 연격까지: 한 번 더 내고 나서 다음 사람
  assert.equal(foe(r).weakened, 3); assert.equal(r.combo, true);
  assert.equal(r.turn, 0); r = play(r, c('earth', 10)); assert.equal(r.phase, 'play'); assert.equal(r.turn, 1);
  const kill = play(setup({ hands, hp: 10 }), [wild(), c('earth', 10)]);
  assert.equal(kill.enemyIndex, 1); assert.equal(kill.enemies[0].outcome, 'recruited'); assert.equal(kill.turn, 1, '물리쳐도 다음 사람 차례');
});

test('별빛으로 막기: 공격을 모두 지우고 다음 차례로. 혼자도, 다른 카드나 동료 카드와 함께도', () => {
  const start = () => { const g = setup({ hands: [[c('earth', 2), wild(), c('fire', 3)], [ally('fire', 2)], [], []], hp: 40 }); foe(g).baseAtk = 99; return play(g, c('earth', 2)); };
  const g = start(); assert.equal(g.phase, 'defend'); assert.equal(E.canDefend(g), true);
  assert.equal(E.defensePlan(g, ['wild-1']).star, true); assert.equal(E.defensePlan(g, ['n-fire-3']).ok, false);
  for (const [cards, assists, left] of [[['wild-1'], [], 1], [['n-fire-3', 'wild-1'], [], 0], [['wild-1'], [{ player: 1, card: 'a-fire' }], 1]]) {
    const { state: r, events } = E.apply(g, { type: 'defend', cards, assists });
    assert.equal(events[0].star, true); assert.equal(events[0].broken, false);
    assert.equal(r.phase, 'play'); assert.equal(r.turn, 1); assert.equal(r.players[0].hand.length, left); assert.ok(ids(r.discard).includes('wild-1')); assert.equal(r.reviveTokens, g.reviveTokens);
  }
  let t = play(setup({ hands: [[s('earth', 4, 'taunt')], [], [wild()], []], suit: 'earth', hp: 40 }), s('earth', 4)); // 도발로 대신 막는 사람도
  t = E.apply(E.apply(t, { type: 'taunt', player: 2 }).state, { type: 'defend', cards: ['wild-1'] }).state; assert.equal(t.turn, 1);
});

test('무지개: 함께 낸 카드가 모두 유리해짐. 혼자는 못 냄', () => {
  // 적은 불: 바람은 원래 0.5배, 물은 1.5배, 땅은 1배
  const hands = [[skill('rainbow'), c('wind', 6), c('water', 6), c('earth', 6), wild()], [ally('wind', 3)], [], []];
  const g = setup({ hands, hp: 40 });
  assert.equal(damage(g, [c('wind', 6), c('water', 6), c('earth', 6)]), 18); // 3 + 9 + 6
  assert.equal(damage(g, [c('wind', 6), c('water', 6), c('earth', 6), skill('rainbow')], { assists: [{ player: 1, card: 'a-wind' }] }), 32); // 9 * 3 + 4.5 = 31.5
  assert.throws(() => play(g, skill('rainbow')), /함께/); assert.throws(() => play(g, [c('wind', 6), skill('rainbow'), wild()]), /한 장/);
  const r = play(g, [c('wind', 6), skill('rainbow')]);
  assert.equal(foe(r).hp, 31); assert.equal(r.phase, 'defend', '반격은 그대로 받음');
  assert.equal(damage(setup({ hands, hp: 40, jobs: JOB('hunter') }), [c('wind', 6), skill('rainbow')]), 12, '사냥꾼의 유리한 상성으로도 침');
});

test('부메랑: 낸 내 카드가 손으로 돌아와 막을 때도 쓸 수 있음. 동료 카드는 안 돌아옴', () => {
  const hands = [[skill('boomerang'), c('fire', 8), s('earth', 8, 'draw'), c('wind', 2)], [ally('earth', 2)], [], []];
  const g = setup({ hands, hp: 40, deck: many('electric', 2, 3, 4, 5, 6, 7) });
  assert.throws(() => play(g, skill('boomerang')), /함께/);
  let r = play(g, [c('fire', 8), s('earth', 8), skill('boomerang')], { assists: [{ player: 1, card: 'a-earth' }] });
  assert.equal(foe(r).hp, 22); assert.equal(r.phase, 'defend');
  assert.deepEqual(ids(r.players[0].hand), ['n-wind-2', 'n-fire-8', 's-earth-8', 'n-electric-2'], '보급까지 받음');
  assert.deepEqual(ids(r.played), ['boomerang', 'a-earth']); assert.equal(r.players[1].hand[0].id, 'n-electric-3');
  r = E.apply(r, { type: 'defend', cards: ['n-fire-8'] }).state; assert.equal(r.turn, 1);
  const kill = play(setup({ hands, hp: 8 }), [c('fire', 8), skill('boomerang')]);
  assert.equal(kill.enemyIndex, 1); assert.ok(ids(kill.players[0].hand).includes('n-fire-8')); assert.ok(!ids(kill.discard).includes('n-fire-8'));
  const full = setup({ hands: [[skill('boomerang'), s('earth', 8, 'draw'), c('wind', 2), c('wind', 3), c('wind', 4)], [], [], []], hp: 40, deck: many('electric', 2, 3, 4, 5, 6, 7) });
  assert.equal(play(full, [s('earth', 8), skill('boomerang')]).players[0].hand.length, 5, '돌아온 카드까지 세어 손패 한도를 지킴');
});

test('혼자 못 내는 스킬만 남고 패스도 못 하면 위기', () => {
  let g = setup({ hands: [[c('fire', 2)], [c('fire', 3)], [c('fire', 4)], [skill('rainbow')]], deck: many('wind', 5, 6, 7, 8, 9) });
  foe(g).weakened = 7;
  for (let i = 0; i < 3; i++) g = E.apply(g, { type: 'pass' }).state;
  assert.equal(g.turn, 3); assert.equal(g.phase, 'crisis');
});

test('동료 카드: 자기 차례에는 내기도 막기도 불가', () => {
  let g = setup({ hands: [[ally('wind', 3), c('earth', 2), c('fire', 9)]], suit: 'fire' });
  assert.throws(() => play(g, ally('wind')));
  g = play(g, c('earth', 2));
  assert.throws(() => E.apply(g, { type: 'defend', cards: ['a-wind', 'n-fire-9'] }));
  // 내 동료 카드는 방어 합에 안 들어감
  assert.equal(E.canDefend(play(setup({ hands: [[ally('wind', 3), c('earth', 2), c('fire', 6)]] }), c('earth', 2))), false);
});

test('동료 카드로 공격 돕기: 숫자는 피해, 효과는 피해 없이 합계만큼', () => {
  const hands = [[c('earth', 5), c('fire', 9)], [aid('draw'), ally('fire', 3)], [ally('water', 3)], []];
  const g = setup({ hands, suit: 'fire', deck: many('electric', 2, 3, 4, 5, 6, 7, 8, 9, 10) });
  assert.equal(E.assistOptions(g).length, 3);
  const assists = [{ player: 1, card: 'aid-draw' }, { player: 2, card: 'a-water' }];
  // 땅5 + 물3 ×1.5 = 9.5 → 10, 모두 한 장씩 뽑기
  const p = E.preview(g, ['n-earth-5'], { assists });
  assert.equal(p.damage, 10); assert.equal(p.total, 8); assert.deepEqual(p.active, ['draw']);
  const r = play(g, c('earth', 5), { assists });
  assert.equal(foe(r).hp, 5); assert.equal(r.deck.length, 5); assert.equal(r.played.length, 3);
  assert.throws(() => play(g, c('earth', 5), { assists: [{ player: 1, card: 'aid-draw' }, { player: 1, card: 'a-fire' }] }), '한 사람이 한 장');
  assert.throws(() => play(g, c('earth', 5), { assists: [{ player: 0, card: 'n-fire-9' }] }));
  assert.throws(() => play(setup({ hands: [[wild()], [ally('fire')]] }), wild(), { assists: [{ player: 1, card: 'a-fire' }] }));
});

test('동료 카드로 막기 돕기: 숫자는 방어, 약화은 공격력을 줄임. 연격은 못 씀', () => {
  const start = (extra) => play(setup({ hands: [[c('earth', 2), c('fire', 5)], extra, [], []] }), c('earth', 2)); // 공격 7, 방어 5
  for (const x of [[], [aid('heal')], [ally('wind', 1)], [aid('combo')]]) assert.equal(E.canDefend(start(x)), false);
  const help = (card) => {
    const g = start([card]);
    assert.equal(E.canDefend(g), true);
    assert.throws(() => E.apply(g, { type: 'defend', cards: ['n-fire-5'] }), '도움 없이는 모자람');
    return E.apply(g, { type: 'defend', cards: ['n-fire-5'], assists: [{ player: 1, card: card.id }] }).state;
  };
  let r = help(ally('wind', 2)); assert.equal(r.turn, 1); assert.deepEqual(ids(r.discard), ['n-fire-5', 'a-wind']); assert.equal(r.players[1].hand.length, 0);
  r = help(aid('weaken')); assert.equal(E.attackOf(foe(r)), 4, '약화은 계속 남음');
});

test('막을 때의 회복은 막은 카드의 합계만큼, 보급은 모두 한 장씩', () => {
  const g = play(setup({ hands: [[c('earth', 2), c('fire', 8)], [aid('draw')], [aid('heal')], []], deck: many('wind', 2, 3, 4), discard: many('water', 3, 4, 5, 6, 7, 8, 9, 10) }), c('earth', 2));
  const p = E.defensePlan(g, ['n-fire-8'], [{ player: 1, card: 'aid-draw' }, { player: 2, card: 'aid-heal' }]);
  assert.equal(p.total, 8); assert.equal(p.heal, 8); assert.equal(p.ok, true);
  const r = E.apply(g, { type: 'defend', cards: ['n-fire-8'], assists: [{ player: 1, card: 'aid-draw' }, { player: 2, card: 'aid-heal' }] }).state;
  assert.deepEqual(r.players.map((x) => x.hand.length), [1, 1, 1, 1]); assert.equal(r.deck.length, 7); assert.deepEqual(ids(r.discard), ['n-fire-8', 'aid-draw', 'aid-heal']);
});

test('한 사람은 한 차례에 한 번만 도움 (공격을 도왔으면 막기는 못 도움)', () => {
  let g = setup({ hands: [[c('earth', 2), c('fire', 7)], [ally('fire', 3), ally('wind', 2)], [ally('water', 1)], []], suit: 'earth' });
  g = play(g, c('earth', 2), { assists: [{ player: 1, card: 'a-fire' }] });
  assert.deepEqual(E.assistOptions(g).map((h) => h.player), [2]);
  assert.throws(() => E.apply(g, { type: 'defend', cards: ['n-fire-7'], assists: [{ player: 1, card: 'a-wind' }] }));
  g = E.apply(g, { type: 'defend', cards: ['n-fire-7'] }).state;
  assert.deepEqual(g.assisted, []);
});

test('정확히 0이면 포섭: 뽑기 더미 맨 위, 같은 사람이 이어서', () => {
  const r = play(setup({ hands: [[c('earth', 8), c('fire', 2)]], suit: 'water', hp: 8, deck: [c('wind', 2)] }), c('earth', 8));
  assert.equal(r.deck[0].kind, 'enemy'); assert.equal(r.deck[0].value, 10); assert.equal(r.deck[0].suit, 'water');
  assert.deepEqual(ids(r.discard), ['n-earth-8']);
  assert.equal(r.turn, 0); assert.equal(r.enemyIndex, 1); assert.equal(r.phase, 'play'); assert.equal(r.enemies[0].outcome, 'recruited');
});

test('초과 처치하면 버린 더미로, 포섭한 센 적은 더 큰 카드', () => {
  const r = play(setup({ hands: [[c('earth', 9), c('fire', 2)]], suit: 'water', hp: 8 }), c('earth', 9));
  assert.equal(r.deck.length, 0); assert.equal(r.discard.length, 2); assert.equal(r.enemies[0].outcome, 'defeated');
  assert.equal(play(setup({ hands: [[c('earth', 8), c('fire', 2)]], suit: 'water', hp: 8, enemyIndex: 3 }), c('earth', 8)).deck[0].value, 15);
});

test('포섭한 적 카드는 큰 숫자의 일반 카드', () => {
  const enemy = { id: 'enemy-x', kind: 'enemy', suit: 'earth', value: 10 };
  const p = E.preview(setup({ hands: [[enemy]], suit: 'electric' }), ['enemy-x']);
  assert.deepEqual(p.active, []); assert.equal(p.damage, 15);
});

test('방어: 모자라면 거부, 별빛 말고 스킬 카드는 0, 버린 뒤 다음 사람', () => {
  let g = setup({ hands: [[c('earth', 2), c('fire', 7), c('fire', 4), skill('rainbow')]] });
  g = play(g, c('earth', 2));
  assert.throws(() => E.apply(g, { type: 'defend', cards: ['n-fire-4', 'rainbow'] }));
  g = E.apply(g, { type: 'defend', cards: ['n-fire-7'] }).state;
  assert.equal(g.turn, 1); assert.deepEqual(ids(g.discard), ['n-fire-7']);
});

test('패스: 반격은 받고, 다른 모두가 패스했으면 불가', () => {
  const suits = ['fire', 'water', 'wind', 'earth'];
  let g = setup({ hands: suits.map((x) => [c(x, 7), c(x, 2)]) });
  for (let i = 0; i < 3; i++) {
    g = E.apply(g, { type: 'pass' }).state;
    assert.equal(g.phase, 'defend');
    g = E.apply(g, { type: 'defend', cards: [`n-${suits[i]}-7`] }).state;
  }
  assert.equal(E.canPass(g), false); assert.throws(() => E.apply(g, { type: 'pass' }));
});

test('부활: 손패를 버리고 가득 뽑기, 반격 무효, 다음 사람', () => {
  let g = play(setup({ hands: [[c('earth', 2), c('fire', 3)]], deck: many('wind', 2, 3, 4, 5, 6, 7, 8, 9) }), c('earth', 2));
  g = fall(g); assert.equal(g.phase, 'crisis');
  g = E.apply(g, { type: 'revive' }).state;
  assert.equal(g.players[0].hand.length, 5); assert.deepEqual(ids(g.discard), ['n-fire-3']);
  assert.equal(g.turn, 1); assert.equal(g.reviveTokens, 0);
});

test('부활: 다른 사람들도 1장씩, 손패가 가득 찬 사람은 빼고. 뽑기 더미가 비면 버린 더미에서', () => {
  const hands = [[c('earth', 2), c('fire', 3)], many('water', 2, 3, 4, 5, 6), [c('water', 7)], []];
  const start = (deck, discard) => fall(play(setup({ hands, deck, discard }), c('earth', 2)));
  const { state: g, events } = E.apply(start(many('wind', 2, 3, 4, 5, 6, 7, 8, 9)), { type: 'revive' });
  assert.deepEqual(g.players.map((p) => p.hand.length), [5, 5, 2, 1]); assert.equal(g.deck.length, 1);
  assert.deepEqual(events[0].draws.map((d) => [d.player, d.card.id]), [[2, 'n-wind-7'], [3, 'n-wind-8']]);
  const short = E.apply(start(many('wind', 2, 3), many('earth', 4, 5, 6, 7)), { type: 'revive' }).state; // 버린 3까지 모두 7장
  assert.deepEqual(short.players.map((p) => p.hand.length), [5, 5, 2, 1]); assert.equal(short.deck.length + short.discard.length, 0);
  const few = E.apply(start(many('wind', 2, 3), many('earth', 4)), { type: 'revive' }).state;
  assert.deepEqual(few.players.map((p) => p.hand.length), [4, 5, 1, 0], '쓰러진 사람이 먼저');
});

test('부활: 모자란 만큼만 버린 더미에서 가져오고 뽑기 더미는 0', () => {
  const full = (suit) => many(suit, 2, 3, 4, 5, 6);
  let g = setup({ hands: [[c('earth', 2), c('fire', 3)], full('water'), full('electric'), full('earth')], deck: [c('wind', 2)], discard: many('wind', 4, 5, 6, 7, 8) });
  g = E.apply(fall(play(g, c('earth', 2))), { type: 'revive' }).state;
  assert.equal(g.players[0].hand.length, 5); assert.equal(g.deck.length, 0);
  assert.equal(g.discard.length, 2); assert.equal(g.players[0].hand[0].id, 'n-wind-2');
});

test('토큰이 없으면 패배, 지배자를 처치하면 승리', () => {
  const lose = fall(play(setup({ hands: [[c('earth', 2), c('fire', 3)]], tokens: 0 }), c('earth', 2)));
  assert.equal(lose.phase, 'over'); assert.equal(lose.result, 'lose');
  const win = play(setup({ hands: [[c('earth', 9)]], hp: 5, enemyIndex: 6 }), c('earth', 9));
  assert.equal(win.phase, 'over'); assert.equal(win.result, 'win');
});

test('막다른 상황: 낼 카드가 없고(동료 카드만 있어도) 패스 불가 → 토큰, 없으면 패배', () => {
  for (const last of [[], [ally('fire')]]) for (const tokens of [1, 0]) {
    let g = setup({ hands: [[c('fire', 2)], [c('fire', 3)], [c('fire', 4)], last], tokens, deck: many('wind', 5, 6, 7, 8, 9) });
    foe(g).weakened = 7;
    for (let i = 0; i < 3; i++) g = E.apply(g, { type: 'pass' }).state;
    assert.equal(g.turn, 3);
    if (!tokens) { assert.equal(g.result, 'lose'); continue; }
    assert.equal(g.phase, 'crisis');
    g = E.apply(g, { type: 'revive' }).state;
    assert.equal(g.turn, 3); assert.equal(g.phase, 'play'); assert.equal(g.players[3].hand.length, 5);
  }
});

test('직업: 겹치지 않게 무작위로 받음', () => {
  const seen = new Set();
  for (let seed = 0; seed < 120; seed++) {
    const jobs = E.createGame(CONFIG, { players: 5, seed }).players.map((p) => p.job);
    assert.equal(new Set(jobs).size, 5); jobs.forEach((j) => { assert.ok(CONFIG.jobs[j]); seen.add(j); });
  }
  assert.equal(seen.size, Object.keys(CONFIG.jobs).length);
});

test('기사와 수호자: 막을 때 방어 추가', () => {
  const hands = [[c('earth', 2), c('fire', 5)]];
  const knight = play(setup({ hands, jobs: JOB('knight') }), c('earth', 2));
  assert.equal(E.apply(knight, { type: 'defend', cards: ['n-fire-5'] }).state.turn, 1);
  const six = [[c('earth', 2), c('fire', 6)]];
  assert.equal(E.canDefend(play(setup({ hands: six, jobs: [null, 'guardian', null, null] }), c('earth', 2))), true);
  assert.equal(E.canDefend(play(setup({ hands: six, jobs: JOB('guardian') }), c('earth', 2))), false, '자기 자신은 해당 없음');
});

test('성직자, 도적', () => {
  // 누가 부활하든 동료들이 2장씩. 손패가 가득 차면 거기까지. 성직자가 쓰러져도 마찬가지
  const hands = [[c('earth', 2), c('fire', 3)], many('water', 2, 3, 4, 5), [c('water', 7)], []];
  for (const jobs of [[null, null, 'cleric', null], JOB('cleric')]) {
    const g = E.apply(fall(play(setup({ hands, jobs, deck: [...many('wind', 2, 3, 4, 5, 6, 7, 8, 9), ...many('electric', 2, 3, 4)] }), c('earth', 2))), { type: 'revive' }).state;
    assert.deepEqual(g.players.map((p) => p.hand.length), [5, 5, 3, 2]);
  }
  for (const [hp, want] of [[8, 'recruited'], [6, 'recruited'], [5, 'defeated']]) {
    assert.equal(play(setup({ hands: [[c('earth', 8), c('fire', 2)]], suit: 'water', hp, jobs: JOB('rogue') }), c('earth', 8)).enemies[0].outcome, want);
  }
});

test('궁수, 사냥꾼, 대장장이, 음유시인', () => {
  const hands = [[c('wind', 6), c('water', 6), s('water', 4, 'heal')], [ally('water', 2), aid('weaken')]];
  assert.equal(damage(setup({ hands, jobs: JOB('archer') }), c('wind', 6)), 6);
  assert.equal(damage(setup({ hands, jobs: JOB('hunter') }), c('water', 6)), 12, '9 + 3');
  assert.equal(damage(setup({ hands, jobs: JOB('hunter') }), c('wind', 6)), 3);
  assert.equal(damage(setup({ hands, jobs: JOB('smith') }), c('water', 6)), 11);
  assert.equal(damage(setup({ hands, jobs: JOB('smith') }), s('water', 4)), 6, '특수 카드에는 없음');
  const bard = setup({ hands, jobs: [null, 'bard', null, null] });
  assert.equal(damage(bard, c('water', 6), { assists: [{ player: 1, card: 'a-water' }] }), 15, '9 + (2+2)×1.5');
  const p = E.preview(bard, ['n-water-6'], { assists: [{ player: 1, card: 'aid-weaken' }] });
  assert.equal(p.damage, 9); assert.equal(p.counter, 1, '약화이 두 번: 7 - 6');
});

test('마법사: 낼 카드의 속성 바꾸기, 적마다 1회', () => {
  const g = setup({ hands: [[c('earth', 5), s('earth', 7, 'weaken'), c('water', 9)]], suit: 'earth', enemyIndex: 3, jobs: JOB('mage') });
  assert.equal(damage(g, c('earth', 5), { suit: 'wind' }), 8);
  const p = E.preview(g, ['s-earth-7'], { suit: 'wind' });
  assert.equal(p.damage, 11); assert.deepEqual(p.active, ['weaken'], '추가 효과는 그대로');
  let r = play(g, c('earth', 5), { suit: 'wind' });
  assert.equal(foe(r).hp, 14); assert.equal(r.played[0].suit, 'earth', '카드 자체는 그대로');
  r.turn = 0; r.phase = 'play';
  assert.throws(() => play(r, s('earth', 7, 'weaken'), { suit: 'wind' }));
  foe(r).hp = 9; r = play(r, c('water', 9));
  assert.equal(r.enemyIndex, 4); assert.equal(E.canUseAbility(r), true);
  assert.throws(() => play(setup({ hands: [[c('earth', 5)]], jobs: JOB('knight') }), c('earth', 5), { suit: 'fire' }));
});

test('지휘관: 카드 1장 주기, 가득 찬 사람은 불가', () => {
  const g = setup({ hands: [[c('earth', 5), c('fire', 9)], many('wind', 2, 3, 4, 5, 6), []], jobs: JOB('commander') });
  assert.throws(() => E.apply(g, { type: 'give', card: 'n-earth-5', player: 1 }));
  assert.throws(() => E.apply(g, { type: 'give', card: 'n-earth-5', player: 0 }));
  const r = E.apply(g, { type: 'give', card: 'n-earth-5', player: 2 }).state;
  assert.deepEqual(ids(r.players[2].hand), ['n-earth-5']); assert.equal(r.phase, 'play'); assert.equal(r.turn, 0);
  assert.equal(E.canUseAbility(r), false);
});

test('정찰병: 위 3장을 보고 순서 바꾸기', () => {
  const g = setup({ hands: [[c('earth', 5)]], deck: many('wind', 2, 3, 4, 5), jobs: JOB('scout') });
  let r = E.apply(g, { type: 'scout' }).state;
  assert.deepEqual(ids(E.scouted(r)), ['n-wind-2', 'n-wind-3', 'n-wind-4']);
  assert.throws(() => E.apply(r, { type: 'arrange', order: ['n-wind-2', 'n-wind-3'] }));
  r = E.apply(r, { type: 'arrange', order: ['n-wind-4', 'n-wind-2', 'n-wind-3'] }).state;
  assert.deepEqual(ids(r.deck), ['n-wind-4', 'n-wind-2', 'n-wind-3', 'n-wind-5']); assert.equal(r.phase, 'play');
});

test('주술사: 적 속성을 바꾸면 상성도 바뀜', () => {
  const g = setup({ hands: [[c('water', 6), c('fire', 4)]], suit: 'electric', jobs: JOB('shaman') });
  assert.equal(damage(g, c('water', 6)), 3);
  assert.throws(() => E.apply(g, { type: 'hex', suit: 'electric' }));
  const r = E.apply(g, { type: 'hex', suit: 'fire' }).state;
  assert.equal(damage(r, c('water', 6)), 9);
  assert.equal(r.phase, 'play'); assert.throws(() => E.apply(r, { type: 'hex', suit: 'wind' }));
});

test('연금술사, 도박사', () => {
  const deck = many('wind', 2, 3, 4, 5);
  let r = E.apply(setup({ hands: [[c('earth', 5), c('fire', 9)]], deck, jobs: JOB('alchemist') }), { type: 'brew', card: 'n-earth-5' }).state;
  assert.deepEqual(ids(r.players[0].hand), ['n-fire-9', 'n-wind-2', 'n-wind-3']); assert.deepEqual(ids(r.discard), ['n-earth-5']);
  r = E.apply(setup({ hands: [many('fire', 2, 3, 4, 5, 6)], deck, jobs: JOB('alchemist') }), { type: 'brew', card: 'n-fire-2' }).state;
  assert.equal(r.players[0].hand.length, 5, '손패 한도까지만');
  r = E.apply(setup({ hands: [[c('earth', 5), c('fire', 9)]], deck, jobs: JOB('gambler') }), { type: 'gamble' }).state;
  assert.deepEqual(ids(r.players[0].hand), ['n-wind-2', 'n-wind-3']); assert.equal(r.discard.length, 2);
  assert.throws(() => E.apply(setup({ hands: [many('fire', 2, 3, 4, 5, 6)], deck, jobs: JOB('gambler') }), { type: 'gamble' }));
});

test('포섭한 적은 일반 카드로 취급 (대장장이 보너스)', () => {
  const enemy = { id: 'enemy-x', kind: 'enemy', suit: 'earth', value: 10 };
  assert.equal(E.preview(setup({ hands: [[enemy]], suit: 'fire', jobs: JOB('smith') }), ['enemy-x']).damage, 12);
});

// ---------- 4단계 ----------
const join = (g, ...cards) => cards.reduce((x, card, player) => (card ? E.apply(x, { type: 'join', player, card: card.id }).state : x), E.apply(g, { type: 'team' }).state);
test('합체 공격: 시작한 사람은 그대로, 동료는 절반 (기획 예시)', () => {
  // 적은 물: 갑 전기 6 → 9, 을 불 8 → 4의 절반 2, 병 물 4 → 2
  const hands = [[c('electric', 6)], [c('fire', 8)], [c('water', 4)], []];
  const g = E.apply(join(setup({ hands, suit: 'water', hp: 30 }), hands[0][0], hands[1][0], hands[2][0]), { type: 'strike' }).state;
  assert.equal(foe(g).hp, 30 - 13);
});
test('합체 공격: 모두 골라야 하고, 상성만 계산, 횟수가 줄고, 반격은 지금 차례인 사람', () => {
  // 적은 불: 물 1.5배, 바람 0.5배. 10*1.5 + (4 + 5*0.5 + 2(동료 카드)) / 2 = 19.25 → 20
  const hands = [[c('water', 10), c('earth', 9)], [s('earth', 4, 'weaken')], [c('wind', 5)], [ally('earth', 2)]];
  let g = join(setup({ hands, hp: 40, jobs: ['smith', null, 'archer', 'bard'] }), hands[0][0], hands[1][0], hands[2][0]);
  assert.equal(E.teamReady(g), false); assert.throws(() => E.apply(g, { type: 'strike' }));
  g = E.apply(g, { type: 'join', player: 3, card: 'a-earth' }).state;
  assert.equal(E.teamReady(g), true);
  g = E.apply(g, { type: 'strike' }).state;
  assert.equal(foe(g).hp, 20); assert.equal(foe(g).weakened, 0);
  assert.equal(g.teamTokens, CONFIG.teamTokens - 1); assert.equal(g.team, null);
  assert.equal(g.phase, 'defend'); assert.equal(g.turn, 0);
  assert.deepEqual(g.players.map((p) => p.hand.length), [1, 0, 0, 0]); assert.equal(g.played.length, 4);
  assert.deepEqual(g.assisted, [3]);
});
test('합체 공격: 딱 0이면 포섭, 손패가 없거나 낼 카드가 없는 사람은 빼고, 거두기와 그만두기', () => {
  const hands = [[c('earth', 5), ally('earth', 1)], [], [wild(), aid('weaken')], [c('electric', 4)]];
  const g = setup({ hands, hp: 7 }); // 5 + 4의 절반
  let t = E.apply(g, { type: 'team' }).state;
  assert.deepEqual(t.team.need, [0, 3]);
  assert.throws(() => E.apply(t, { type: 'join', player: 0, card: 'a-earth' }), /속성/); // 내 차례에는 동료 카드 불가
  assert.throws(() => E.apply(t, { type: 'join', player: 2, card: 'wild-1' }));
  t = join(g, hands[0][0], null, null, hands[3][0]);
  assert.equal(E.teamReady(E.apply(t, { type: 'join', player: 3, card: null }).state), false);
  assert.deepEqual(E.apply(t, { type: 'cancel' }).state, g);
  const won = E.apply(t, { type: 'strike' }).state;
  assert.equal(won.enemies[0].outcome, 'recruited'); assert.equal(won.turn, 0); assert.equal(won.enemyIndex, 1);
});
test('합체 공격: 횟수가 없거나, 낼 사람이 혼자거나, 시작할 사람이 낼 카드가 없으면 불가', () => {
  const g = setup({ hands: [[c('earth', 5)], [], [], []] });
  assert.equal(E.canTeam(g), false);
  g.players[1].hand = [c('fire', 3)]; assert.equal(E.canTeam(g), true);
  g.players[0].hand = [wild(), ally('fire')]; g.players[2].hand = [c('fire', 4)]; assert.equal(E.canTeam(g), false);
  g.players[0].hand = [c('earth', 5)]; g.teamTokens = 0; assert.equal(E.canTeam(g), false); assert.throws(() => E.apply(g, { type: 'team' }));
});
test('합체 방어: 막은 만큼 반격이 줄고, 남은 것은 평소처럼 막음', () => {
  // 반격 7(기본) → 20 으로. 나 4 + (불 8 + 물 5 + 동료 땅 3) / 2 = 12
  const hands = [[c('earth', 2), c('wind', 4), c('wind', 8)], [c('fire', 8)], [c('water', 5)], [ally('earth', 3), ally('fire', 2)]];
  const start = setup({ hands, hp: 40 }); foe(start).baseAtk = 20;
  let g = play(start, c('earth', 2));
  assert.equal(E.canDefend(g), false); assert.equal(E.canTeam(g), true);
  let t = join(g, hands[0][1], hands[1][0], hands[2][0], hands[3][0]);
  assert.equal(t.team.block, true); assert.equal(E.counterOf(t), 20);
  assert.deepEqual(E.apply(t, { type: 'cancel' }).state, g, '그만두면 막기로 돌아감');
  const { state, events } = E.apply(t, { type: 'strike' }); g = state;
  assert.deepEqual([events[0].type, events[0].amount, events[0].left], ['wall', 12, 8]);
  assert.equal(foe(g).hp, 38, '피해는 없음'); assert.equal(g.phase, 'defend'); assert.equal(g.turn, 0); assert.equal(E.counterOf(g), 8); assert.equal(E.attackOf(foe(g)), 20);
  assert.equal(g.teamTokens, 1); assert.equal(g.discard.length, 4); assert.deepEqual(g.assisted, [3]);
  assert.deepEqual(E.assistOptions(g), [], '합체에 동료 카드를 낸 사람은 더 못 보탬');
  assert.equal(E.canTeam(g), false, '동료들에게 낼 카드가 없으면 또 합체할 수 없음');
  g = E.apply(g, { type: 'defend', cards: ['n-wind-8'] }).state;
  assert.equal(g.turn, 1); assert.equal(g.blocked, 0); assert.equal(E.counterOf(g), 20, '다음 반격은 다시 그대로');
});
test('합체 방어: 다 막으면 바로 다음 차례. 손이 빈 사람도 시작할 수 있고, 기사와 수호자의 방어도 셈', () => {
  const start = (jobs) => { const g = setup({ hands: [[c('earth', 2)], [c('fire', 10)], [], [c('water', 2)]], hp: 40, jobs }); foe(g).baseAtk = 8; return play(g, c('earth', 2)); };
  let g = E.apply(join(start(false), null, c('fire', 10), null, c('water', 2)), { type: 'strike' }).state; // 5 + 1 = 6
  assert.equal(g.phase, 'defend'); assert.equal(E.counterOf(g), 2);
  for (const jobs of [JOB('knight')]) { g = E.apply(join(start(jobs), null, c('fire', 10), null, c('water', 2)), { type: 'strike' }).state; assert.equal(g.phase, 'play'); assert.equal(g.turn, 1); }
  const alone = play(setup({ hands: [[c('earth', 2), c('fire', 3)], [aid('draw')], [], []], hp: 40 }), c('earth', 2));
  assert.equal(E.canTeam(alone), false); assert.throws(() => E.apply(alone, { type: 'team' }));
});
test('합체 방어: 도발로 대신 막는 중에도 되고, 순서는 원래대로', () => {
  let g = play(setup({ hands: [[s('earth', 4, 'taunt'), c('fire', 8)], [], [c('water', 5)], []], suit: 'earth', hp: 40 }), s('earth', 4));
  g = E.apply(g, { type: 'taunt', player: 2 }).state;
  g = E.apply(join(g, c('fire', 8), null, c('water', 5)), { type: 'strike' }).state; // 5 + 4 ≥ 7
  assert.equal(g.phase, 'play'); assert.equal(g.turn, 1);
});
test('이번 차례에 동료 카드를 보탠 사람은 합체에 동료 카드를 또 못 냄', () => {
  const g = play(setup({ hands: [[c('earth', 2), c('fire', 3)], [ally('fire', 3), ally('wind', 2)], [c('water', 4)], []], hp: 40 }), c('earth', 2), { assists: [{ player: 1, card: 'a-fire' }] });
  assert.deepEqual(E.apply(g, { type: 'team' }).state.team.need, [0, 2]);
});
test('상성: 카드마다 배율을 먼저 곱하고 그다음 더함', () => {
  // 적은 불. 물 5 ×1.5 = 7.5, 바람 5 ×0.5 = 2.5, 땅 5 = 5 → 15. 합계 15 에 한꺼번에 곱하지 않는다
  const g = setup({ hands: [[c('water', 5), c('wind', 5), c('earth', 5)], [ally('water', 3)], [], []], hp: 60 });
  const p = E.preview(g, ['n-water-5', 'n-wind-5', 'n-earth-5'], { assists: [{ player: 1, card: 'a-water' }] });
  assert.deepEqual(p.parts, { 'n-water-5': 7.5, 'n-wind-5': 2.5, 'n-earth-5': 5, 'a-water': 4.5 });
  assert.equal(p.damage, 20); // 19.5 → 20
  assert.equal(foe(play(g, [c('water', 5), c('wind', 5), c('earth', 5)])).hp, 45);
});
test('장난꾸러기: 첫 적과 지배자를 빼고 정해진 수만큼, 서로 다르게', () => {
  for (let seed = 0; seed < 100; seed++) {
    const { enemies } = E.createGame(CONFIG, { seed });
    const list = enemies.map((e) => e.prank).filter(Boolean);
    assert.equal(list.length, CONFIG.pranks.count); assert.equal(new Set(list).size, list.length);
    assert.equal(enemies[0].prank, null); assert.equal(enemies.at(-1).prank, null);
  }
});
test('간식 도둑: 차례마다 2장 이상 가진 누군가의 1장이 버린 더미로', () => {
  const g = setup({ hands: [[c('earth', 2), c('fire', 7)], [c('fire', 3)], [c('water', 5), c('water', 6), c('water', 7)], []], hp: 30 });
  foe(g).prank = 'thief'; foe(g).baseAtk = 0;
  const { state, events } = E.apply(g, { type: 'pass' });
  const { card } = events.find((e) => e.type === 'steal');
  assert.equal(state.stolen.card, card); assert.ok([0, 2].includes(state.stolen.player));
  assert.ok(state.discard.includes(card)); assert.equal(state.players.reduce((n, p) => n + p.hand.length, 0), 5);
});

test('기기에 보내는 정보: 자기 손패만 있고, 테스트 플레이는 모든 자리', () => {
  const S = require('../js/sync.js');
  const g = E.createGame(CONFIG, { players: 4, seed: 9 });
  const pub = JSON.stringify(S.publicView(g, {}));
  for (const p of g.players) for (const card of p.hand) assert.ok(!pub.includes(card.id));
  for (const key of ['seed', 'rng', 'hand"']) assert.ok(!pub.includes(`"${key}`));
  const one = S.privateView(g, [2]);
  assert.deepEqual(one.hands, { 2: g.players[2].hand });
  const mine = S.clientState(JSON.parse(pub), one);
  assert.deepEqual(mine.players[2].hand, g.players[2].hand);
  assert.ok(mine.players[0].hand.every((x) => x.kind === 'hidden'));
  const all = S.clientState(JSON.parse(pub), S.privateView(g, [0, 1, 2, 3]));
  assert.deepEqual(all.players.map((p) => p.hand), g.players.map((p) => p.hand));
});

test('쉼터에서 고른 것은 모두에게 보이고, 다음 적은 숨김', () => {
  const S = require('../js/sync.js');
  let g = play(setup({ hands: [[c('earth', 9)], [], [], []], hp: 5, enemyIndex: 4 }), c('earth', 9));
  g = E.apply(g, { type: 'rest', player: 2, pick: 'skill' }).state;
  const pub = S.publicView(g, {});
  assert.deepEqual(pub.rest, { picks: { 2: 'skill' } });
  assert.deepEqual(pub.enemies[5], { tier: 'ascendant', rest: false, outcome: null });
});

test('보태는 동료 카드는 숫자인지 효과인지만 알림', () => {
  const S = require('../js/sync.js');
  const g = setup({ hands: [[c('fire', 5)], [ally('water', 3)], [aid('weaken')], []] });
  const offers = E.assistOptions(g);
  const pub = JSON.parse(JSON.stringify(S.publicView(g, { offers })));
  assert.deepEqual(pub.offers, [{ player: 1, type: 'number' }, { player: 2, type: 'effect' }]);
  const view = (seat) => S.clientState(pub, S.privateView(g, [seat], offers));
  assert.deepEqual(view(0).offers.map((o) => o.id), [null, null]);
  assert.ok(view(0).players[1].hand.every((x) => x.kind === 'hidden'));
  assert.deepEqual(view(1).offers.map((o) => o.id), ['a-water', null], '보탠 본인만 자기 카드를 안다');
});

test('index.html 의 파일 주소에 지금 버전이 붙어 있음 (옛 파일과 섞이지 않게)', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
  const files = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(files.length > 10);
  for (const f of files) assert.ok(f.endsWith(`?v=${CONFIG.version}`), f);
});

test('인원은 3~5명만', () => {
  assert.deepEqual(Object.keys(CONFIG.players), ['3', '4', '5']);
  assert.throws(() => E.createGame(CONFIG, { players: 1 }));
});

test('무작위 3000판: 원본이 안 바뀌고, 카드가 사라지거나 늘지 않고, 반드시 끝남', () => {
  let seed = 12345;
  const r = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const any = (list) => list[Math.floor(r() * list.length)];
  let helped = 0; let struck = 0; let taunted = 0; let combos = 0; let rested = 0; let fell = 0; let walls = 0; let backs = 0;
  for (let i = 0; i < 3000; i++) {
    const n = [3, 4, 5][i % 3];
    let g = E.createGame(CONFIG, { players: n, seed: i });
    const base = g.deck.length + g.players.reduce((a, p) => a + p.hand.length, 0);
    let steps = 0; let gifts = 0;
    while (g.phase !== 'over') {
      assert.ok(++steps < 3000, '끝나지 않는 판');
      const { hand, job } = g.players[g.turn];
      const own = hand.filter(E.usable);
      const suits = E.suitsOf(g);
      let a;
      if (g.phase === 'rest') {
        const player = any(g.players.map((_, k) => k));
        a = { type: 'rest', player, pick: any(['token', 'skill', ...(g.players[player].hand.length < g.rules.handLimit ? ['hand'] : []), null]) };
        rested++;
      } else if (E.canTeam(g) && (r() < 0.1 || (g.phase === 'play' && !own.length && !E.canPass(g)))) { a = { type: 'team' }; if (g.phase === 'defend') walls++; }
      else if (g.phase === 'team') {
        const wait = g.team.need.filter((k) => !g.team.cards[k]);
        a = wait.length ? { type: 'join', player: wait[0], card: any(g.players[wait[0]].hand.filter((x) => E.teamCard(g, wait[0], x))).id } : { type: 'strike' };
        if (!wait.length) struck++;
      } else if (g.phase === 'play') {
        const first = any(own.filter((x) => !x.skill || x.skill === 'wild'));
        const card = any(hand) || {};
        const free = g.players.map((_, k) => k).filter((k) => E.canReceive(g, k));
        if (E.canUseAbility(g) && (r() < 0.5 || (!first && !E.canPass(g)))) {
          a = { scout: { type: 'scout' }, commander: { type: 'give', card: card.id, player: any(free) }, gambler: { type: 'gamble' },
            alchemist: { type: 'brew', card: card.id }, shaman: { type: 'hex', suit: any(suits.filter((x) => x !== E.enemyOf(g).suit)) },
            mage: first && { type: 'play', cards: [first.id], ...(first.kind === 'skill' ? {} : { suit: any(suits) }) } }[job];
        } else if (first && (r() < 0.9 || !E.canPass(g))) {
          const star = any(own.filter((x) => x.kind === 'skill'));
          const same = first.kind === 'skill' ? [first] : own.filter((x) => x.kind !== 'skill' && x.value === first.value).concat(star && r() < 0.5 ? [star] : []);
          const helpers = first.kind === 'skill' ? [] : E.assistOptions(g).filter((h, k, l) => l.findIndex((q) => q.player === h.player) === k && r() < 0.6);
          a = { type: 'play', cards: ids(same), assists: helpers.map((h) => ({ player: h.player, card: h.card.id })) };
        } else a = { type: 'pass' };
      } else if (g.phase === 'defend') {
        // 카드를 하나씩 늘려 가고, 그래도 모자라면 동료 카드 조합을 찾는다
        const chosen = [];
        for (const x of own) { if (E.defensePlan(g, chosen, []).ok) break; chosen.push(x.id); }
        let sets = [[]];
        if (!E.defensePlan(g, chosen, []).ok) for (const h of E.assistOptions(g)) sets = sets.flatMap((l) => (l.some((q) => q.player === h.player) ? [l] : [l, [...l, { player: h.player, card: h.card.id }]]));
        let assists = sets.find((l) => E.defensePlan(g, chosen, l).ok);
        assert.equal(!!assists, E.canDefend(g), '막을 수 있다고 했으면 방법이 있고, 없다고 했으면 없어야 함');
        if (!assists) { assists = any(sets); fell++; }
        if (assists.length) helped++;
        a = { type: 'defend', cards: chosen, assists };
      } else if (g.phase === 'taunt') { a = { type: 'taunt', player: Math.floor(r() * n) }; taunted++; }
      else if (g.phase === 'scout') a = { type: 'arrange', order: ids(E.scouted(g)).reverse() };
      else a = { type: 'revive' };
      const before = i % 50 === 0 ? JSON.stringify(g) : null;
      const { state: next, events } = E.apply(g, a);
      for (const e of events) { if (e.type === 'rest') gifts += e.gifts.length; if (e.type === 'back') backs++; }
      if (next.combo) combos++;
      if (before) assert.equal(JSON.stringify(g), before);
      g = next;
      const all = [...g.deck, ...g.discard, ...g.played, ...g.players.flatMap((p) => p.hand)];
      assert.equal(all.length, base + gifts + g.enemies.filter((e) => e.outcome && e.tier !== 'ruler').length);
      assert.equal(new Set(ids(all)).size, all.length);
      g.players.forEach((p) => assert.ok(p.hand.length <= g.rules.handLimit + 2)); // 쉼터의 스킬 카드는 한도를 넘어도 받는다
    }
  }
  assert.ok(struck > 1000); assert.ok(taunted > 500); assert.ok(combos > 500); assert.ok(rested > 500); assert.ok(fell > 500); assert.ok(walls > 500); assert.ok(backs > 500);
  assert.ok(helped > 50, `동료가 막기를 도운 횟수 ${helped}`);
});

test('연출용: 합체 공격의 각자 몫을 더하면 피해와 같고, 낸 카드 목록이 맞음', () => {
  const S = require('../js/sync.js');
  let s = E.createGame(CONFIG, { players: 3, seed: 4, jobs: false, first: 0 });
  const enemy = E.enemyOf(s); enemy.suit = 'water'; enemy.hp = enemy.maxHp = 99;
  const card = (suit, value) => ({ id: `${suit}${value}`, kind: 'normal', suit, value });
  s.players[0].hand = [card('electric', 6), card('wind', 10)]; s.players[1].hand = [card('fire', 8)]; s.players[2].hand = [card('water', 4)];
  s = E.apply(s, { type: 'team' }).state;
  [['electric6', 0], ['fire8', 1], ['water4', 2]].forEach(([id, player]) => { s = E.apply(s, { type: 'join', player, card: id }).state; });
  const parts = [0, 1, 2].map((player) => E.teamDamagePart(s, { player, card: s.players[player].hand[0] }));
  assert.deepEqual(parts, [9, 2, 2]);
  const { events } = E.apply(s, { type: 'strike' });
  assert.equal(events.find((e) => e.type === 'damage').amount, 13);
  const gone = S.goneCards(events);
  assert.deepEqual(gone, ['electric6', 'fire8', 'water4']);
  assert.deepEqual(S.privateView(s, [0], [], gone).hands[0].map((c) => c.id), ['wind10']);
  assert.equal(S.privateView(s, [0], []).hands[0].length, 2);
});

test('효과음: 쓰는 이름마다 파일이 있고, 남는 파일이 없음', () => {
  const fs = require('fs'); const path = require('path');
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const table = read('js/sound.js').match(/const FILES = (\{[\s\S]*?\});/)[1];
  const files = new Function(`return ${table}`)();
  const want = Object.entries(files).flatMap(([n, k]) => (k > 1 ? Array.from({ length: k }, (_, i) => `${n}-${i + 1}.mp3`) : [`${n}.mp3`])).sort();
  assert.deepEqual(fs.readdirSync(path.join(__dirname, '../sound')).filter((f) => f.endsWith('.mp3')).sort(), want);
  // 코드에서 부르는 이름이 모두 표에 있는지
  for (const f of ['show', 'host', 'local', 'player', 'handctl', 'main', 'ui']) {
    for (const [, name] of read(`js/${f}.js`).matchAll(/(?:sfx|say|SE_SOUND\.play)\('([a-z-]+)'/g)) assert.ok(files[name], `${f}.js: ${name}`);
  }
  for (const suit of Object.keys(CONFIG.suits)) for (const k of ['cast', 'hit']) assert.ok(files[`${k}-${suit}`], `${k}-${suit}`);
  for (const f of Object.keys(CONFIG.foes)) assert.ok(files[f], f);
  for (const p of Object.keys(CONFIG.pranks.list)) assert.ok(files[p], p);
});
