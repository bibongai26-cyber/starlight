// 실행: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const CONFIG = require('../js/config.js');
const E = require('../js/engine.js');

const c = (suit, value) => ({ id: `${suit}-${value}`, kind: 'number', suit, value });
const ally = (suit) => ({ id: `${suit}-ally`, kind: 'ally', suit, value: 1 });
const wild = (n = 1) => ({ id: `wild-${n}`, kind: 'wild', suit: null, value: 0 });

// 규칙 검사용 고정 수치 (config.js의 밸런스를 바꿔도 규칙 검사는 그대로)
const RULES = JSON.parse(JSON.stringify(CONFIG));
RULES.abilityPer = 'enemy';
RULES.players[4] = { hand: 5, wilds: 2, hp: [15, 22, 35], atk: [7, 11, 14] };

// 원하는 상황을 만든다: 0번 차례, 적 속성 지정
function setup({ hands, suit = 'fire', deck = [], discard = [], hp, enemyIndex = 0, tokens = 1, players = 4, jobs = false } = {}) {
  const s = E.createGame(RULES, { players, seed: 1, first: 0, jobs });
  s.players.forEach((p, i) => { p.hand = (hands && hands[i]) || []; });
  s.deck = deck; s.discard = discard; s.enemyIndex = enemyIndex; s.reviveTokens = tokens;
  const e = s.enemies[enemyIndex];
  e.suit = suit; if (hp) e.hp = hp;
  return s;
}
const play = (s, ...cards) => E.apply(s, { type: 'play', cards: cards.map((x) => x.id) });
const ids = (cards) => cards.map((x) => x.id);

test('준비: 인원별 카드 수, 손패, 적 구성', () => {
  for (const n of [3, 4, 5]) {
    const total = 40 + CONFIG.players[n].wilds;
    const s = E.createGame(CONFIG, { players: n, seed: 7 });
    const hands = s.players.flatMap((p) => p.hand);
    assert.equal(s.deck.length + hands.length, total);
    assert.equal(new Set(ids([...s.deck, ...hands])).size, total);
    s.players.forEach((p) => assert.equal(p.hand.length, CONFIG.players[n].hand));
    assert.deepEqual(s.enemies.map((e) => e.tier), ['minion', 'minion', 'minion', 'general', 'general', 'general', 'boss']);
    for (const t of ['minion', 'general']) {
      assert.equal(new Set(s.enemies.filter((e) => e.tier === t).map((e) => e.suit)).size, 3);
    }
  }
});

test('같은 시드는 같은 판', () => {
  assert.deepEqual(E.createGame(CONFIG, { seed: 5 }), E.createGame(CONFIG, { seed: 5 }));
});

test('함께 낼 수 있는 조합', () => {
  const s = setup();
  const ok = (...x) => assert.equal(E.playError(s, x), null);
  const no = (...x) => assert.ok(E.playError(s, x));
  ok(c('fire', 9)); ok(wild());
  ok(c('fire', 5), c('wind', 5));
  ok(c('fire', 3), c('wind', 3), c('water', 3));
  ok(c('fire', 2), c('wind', 2), c('water', 2), c('earth', 2));
  ok(ally('fire'), c('wind', 10)); ok(ally('fire'), ally('wind')); ok(ally('fire'), ally('wind'), ally('earth'));
  no(); no(c('fire', 6), c('wind', 6)); no(c('fire', 3), c('wind', 4));
  no(c('fire', 3), c('wind', 3), c('water', 3), c('earth', 3));
  no(ally('fire'), c('wind', 3), c('water', 3)); no(wild(), c('fire', 2)); no(wild(), ally('fire')); no(wild(1), wild(2));
});

test('불: 피해 2배, 면역이면 숫자 피해만', () => {
  const hands = [[c('fire', 5), c('earth', 9)]];
  assert.equal(E.enemyOf(play(setup({ hands, suit: 'water' }), c('fire', 5)).state).hp, 5);
  assert.equal(E.enemyOf(play(setup({ hands, suit: 'fire' }), c('fire', 5)).state).hp, 10);
});

test('효과 값은 낸 카드의 합계: 불5+물5 → 피해 20, 회복 10', () => {
  const discard = [2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => c('earth', v)).concat([2, 3, 4].map((v) => c('wind', v)));
  const s = setup({ hands: [[c('fire', 5), c('water', 5), c('fire', 10)]], suit: 'earth', discard, enemyIndex: 3, deck: [c('fire', 2)] });
  const r = play(s, c('fire', 5), c('water', 5)).state;
  assert.equal(E.enemyOf(r).hp, 2);
  assert.equal(r.deck.length, 11); assert.equal(r.discard.length, 2);
  assert.equal(r.deck[0].id, 'fire-2', '회복한 카드는 더미 아래로');
});

test('물이 바람보다 먼저: 회복한 카드를 바로 뽑을 수 있음', () => {
  const s = setup({ hands: [[c('water', 2), c('wind', 2), c('fire', 10)]], suit: 'earth', discard: [c('fire', 3), c('fire', 4), c('fire', 6), c('fire', 7)] });
  const r = play(s, c('water', 2), c('wind', 2)).state;
  assert.deepEqual(r.players.map((p) => p.hand.length), [2, 1, 1, 1]);
});

test('바람: 현재 차례부터 한 장씩, 가득 찬 사람은 건너뜀', () => {
  const full = [2, 3, 4, 5, 6].map((v) => c('earth', v));
  const deck = [2, 3, 4, 5, 6, 7].map((v) => c('fire', v));
  const s = setup({ hands: [[c('wind', 4), c('water', 10)], full, [], []], suit: 'earth', deck });
  const r = play(s, c('wind', 4)).state;
  assert.deepEqual(r.players.map((p) => p.hand.length), [3, 5, 1, 1]);
  assert.deepEqual(ids(r.deck), ['fire-6', 'fire-7']);
  assert.equal(r.players[2].hand[0].id, 'fire-3');
});

test('바람: 모두 가득 차거나 더미가 비면 멈춤', () => {
  const r = play(setup({ hands: [[c('wind', 9), c('water', 10)]], suit: 'earth', deck: [c('fire', 2)] }), c('wind', 9)).state;
  assert.equal(r.deck.length, 0); assert.equal(r.players[0].hand.length, 2);
});

test('땅: 공격력 감소가 누적되고 0이면 반격 없음', () => {
  let s = setup({ hands: [[c('earth', 4), c('fire', 3)], [c('earth', 3)]], suit: 'fire' });
  s = play(s, c('earth', 4)).state;
  assert.equal(E.attackOf(E.enemyOf(s)), 3); assert.equal(s.phase, 'defend');
  s = E.apply(s, { type: 'defend', cards: ['fire-3'] }).state;
  s = play(s, c('earth', 3)).state;
  assert.equal(E.attackOf(E.enemyOf(s)), 0); assert.equal(s.phase, 'play'); assert.equal(s.turn, 2);
});

test('만능: 면역 해제, 반격 없음, 다음 차례 지정, 막혔던 땅 적용', () => {
  let s = setup({ hands: [[c('earth', 4), c('fire', 7)], [wild()], [], [c('earth', 2)]], suit: 'earth' });
  s = play(s, c('earth', 4)).state;
  assert.equal(E.attackOf(E.enemyOf(s)), 7);
  s = E.apply(s, { type: 'defend', cards: ['fire-7'] }).state;
  s = play(s, wild()).state;
  assert.equal(s.phase, 'chooseNext'); assert.equal(E.enemyOf(s).hp, 11);
  assert.equal(E.attackOf(E.enemyOf(s)), 3);
  s = E.apply(s, { type: 'chooseNext', player: 3 }).state;
  assert.equal(s.turn, 3); assert.equal(s.phase, 'play');
  s = play(s, c('earth', 2)).state;
  assert.equal(E.attackOf(E.enemyOf(s)), 1);
});

test('정확히 0이면 포섭: 뽑기 더미 맨 위, 같은 사람이 이어서', () => {
  const s = setup({ hands: [[c('earth', 8), c('fire', 2)]], suit: 'water', hp: 8, deck: [c('wind', 2)] });
  const r = play(s, c('earth', 8)).state;
  assert.equal(r.deck[0].kind, 'enemy'); assert.equal(r.deck[0].value, 10); assert.equal(r.deck[0].suit, 'water');
  assert.deepEqual(ids(r.discard), ['earth-8']);
  assert.equal(r.turn, 0); assert.equal(r.enemyIndex, 1); assert.equal(r.phase, 'play'); assert.equal(r.enemies[0].outcome, 'recruited');
});

test('초과 처치하면 버린 더미로', () => {
  const r = play(setup({ hands: [[c('earth', 9), c('fire', 2)]], suit: 'water', hp: 8 }), c('earth', 9)).state;
  assert.equal(r.deck.length, 0); assert.equal(r.discard.length, 2); assert.equal(r.enemies[0].outcome, 'defeated');
});

test('포섭한 장군의 값은 15', () => {
  const r = play(setup({ hands: [[c('earth', 8), c('fire', 2)]], suit: 'water', hp: 8, enemyIndex: 3 }), c('earth', 8)).state;
  assert.equal(r.deck[0].value, 15);
});

test('방어: 모자라면 거부, 만능은 0, 버린 뒤 다음 사람', () => {
  let s = setup({ hands: [[c('water', 2), c('fire', 7), c('fire', 4), wild()]], suit: 'fire' });
  s = play(s, c('water', 2)).state;
  assert.throws(() => E.apply(s, { type: 'defend', cards: ['fire-4', 'wild-1'] }));
  s = E.apply(s, { type: 'defend', cards: ['fire-7'] }).state;
  assert.equal(s.turn, 1); assert.deepEqual(ids(s.discard), ['fire-7']);
});

test('패스: 반격은 받고, 다른 모두가 패스했으면 불가', () => {
  const hands = [0, 1, 2, 3].map((i) => [c(E.SUITS[i], 7), c(E.SUITS[i], 2)]);
  let s = setup({ hands });
  for (let i = 0; i < 3; i++) {
    s = E.apply(s, { type: 'pass' }).state;
    assert.equal(s.phase, 'defend');
    s = E.apply(s, { type: 'defend', cards: [`${E.SUITS[i]}-7`] }).state;
  }
  assert.equal(E.canPass(s), false);
  assert.throws(() => E.apply(s, { type: 'pass' }));
});

test('부활 토큰: 손패를 버리고 가득 뽑기, 반격 무효, 다음 사람', () => {
  const deck = [2, 3, 4, 5, 6, 7].map((v) => c('wind', v));
  let s = setup({ hands: [[c('water', 2), c('fire', 3)]], suit: 'fire', deck });
  s = play(s, c('water', 2)).state;
  assert.equal(s.phase, 'crisis');
  s = E.apply(s, { type: 'revive' }).state;
  assert.equal(s.players[0].hand.length, 5); assert.deepEqual(ids(s.discard), ['fire-3']);
  assert.equal(s.turn, 1); assert.equal(s.reviveTokens, 0);
});

test('부활 토큰: 모자란 만큼만 버린 더미에서 가져오고 뽑기 더미는 0', () => {
  let s = setup({ hands: [[c('earth', 2), c('fire', 3)]], suit: 'fire', deck: [c('wind', 2)], discard: [4, 5, 6, 7, 8].map((v) => c('wind', v)) });
  s = E.apply(play(s, c('earth', 2)).state, { type: 'revive' }).state;
  assert.equal(s.players[0].hand.length, 5); assert.equal(s.deck.length, 0);
  assert.equal(s.discard.length, 2); assert.equal(s.players[0].hand[0].id, 'wind-2');
});

test('토큰이 없으면 패배', () => {
  const s = play(setup({ hands: [[c('water', 2), c('fire', 3)]], tokens: 0 }), c('water', 2)).state;
  assert.equal(s.phase, 'over'); assert.equal(s.result, 'lose');
});

test('막다른 상황: 손패 0장 + 패스 불가 → 토큰, 없으면 패배', () => {
  for (const tokens of [1, 0]) {
    let s = setup({ hands: [[c('fire', 2)], [c('fire', 3)], [c('fire', 4)], []], tokens, deck: [5, 6, 7, 8, 9].map((v) => c('wind', v)) });
    E.enemyOf(s).shield = 7;
    for (let i = 0; i < 3; i++) s = E.apply(s, { type: 'pass' }).state;
    assert.equal(s.turn, 3);
    if (tokens) {
      assert.equal(s.phase, 'crisis');
      s = E.apply(s, { type: 'revive' }).state;
      assert.equal(s.turn, 3); assert.equal(s.phase, 'play'); assert.equal(s.players[3].hand.length, 5);
    } else assert.equal(s.result, 'lose');
  }
});

const JOB = (job) => [job, null, null, null];

test('직업: 겹치지 않게 무작위로 받음', () => {
  const seen = new Set();
  for (let seed = 0; seed < 60; seed++) {
    const jobs = E.createGame(CONFIG, { players: 5, seed }).players.map((p) => p.job);
    assert.equal(new Set(jobs).size, 5); jobs.forEach((j) => { assert.ok(CONFIG.jobs[j]); seen.add(j); });
  }
  assert.equal(seen.size, 6);
});

test('기사: 방어 +2', () => {
  let s = setup({ hands: [[c('water', 2), c('fire', 5)]], jobs: JOB('knight') });
  s = play(s, c('water', 2)).state;
  assert.equal(s.phase, 'defend');
  assert.equal(E.apply(s, { type: 'defend', cards: ['fire-5'] }).state.turn, 1);
  const other = setup({ hands: [[c('water', 2), c('fire', 5)]], jobs: JOB('rogue') });
  assert.equal(play(other, c('water', 2)).state.phase, 'crisis');
});

test('성직자: 회복 +2, 면역이면 없음', () => {
  const discard = [2, 3, 4, 5, 6, 7, 8].map((v) => c('earth', v));
  const hands = [[c('water', 3), c('fire', 10)]];
  assert.equal(play(setup({ hands, suit: 'earth', discard, jobs: JOB('cleric') }), c('water', 3)).state.deck.length, 5);
  assert.equal(play(setup({ hands, suit: 'water', discard, jobs: JOB('cleric') }), c('water', 3)).state.deck.length, 0);
});

test('도적: 2까지 초과해도 포섭', () => {
  for (const [hp, want] of [[8, 'recruited'], [6, 'recruited'], [5, 'defeated']]) {
    const s = setup({ hands: [[c('earth', 8), c('fire', 2)]], suit: 'water', hp, jobs: JOB('rogue') });
    assert.equal(play(s, c('earth', 8)).state.enemies[0].outcome, want);
  }
});

test('마법사: 낸 카드의 속성 바꾸기, 적마다 1회', () => {
  const s = setup({ hands: [[c('earth', 5), c('earth', 7), c('fire', 9)]], suit: 'earth', enemyIndex: 3, jobs: JOB('mage') });
  let r = E.apply(s, { type: 'play', cards: ['earth-5'], suit: 'fire' }).state;
  assert.equal(E.enemyOf(r).hp, 12); assert.equal(r.played[0].suit, 'earth', '카드 자체는 그대로');
  r.turn = 0; r.phase = 'play';
  assert.throws(() => E.apply(r, { type: 'play', cards: ['earth-7'], suit: 'fire' }));
  r = E.apply(r, { type: 'play', cards: ['fire-9'] }).state; // 18 피해로 처치, 다음 적
  assert.equal(r.enemyIndex, 4); assert.equal(E.canUseAbility(r), true);
  assert.throws(() => E.apply(setup({ hands: [[c('earth', 5)]], jobs: JOB('knight') }), { type: 'play', cards: ['earth-5'], suit: 'fire' }));
});

test('지휘관: 카드 1장 주기, 가득 찬 사람은 불가', () => {
  const full = [2, 3, 4, 5, 6].map((v) => c('wind', v));
  const s = setup({ hands: [[c('earth', 5), c('fire', 9)], full, []], jobs: JOB('commander') });
  assert.throws(() => E.apply(s, { type: 'give', card: 'earth-5', player: 1 }));
  assert.throws(() => E.apply(s, { type: 'give', card: 'earth-5', player: 0 }));
  const r = E.apply(s, { type: 'give', card: 'earth-5', player: 2 }).state;
  assert.deepEqual(ids(r.players[2].hand), ['earth-5']); assert.equal(r.phase, 'play'); assert.equal(r.turn, 0);
  assert.equal(E.canUseAbility(r), false);
});

test('정찰병: 위 3장을 보고 순서 바꾸기', () => {
  const s = setup({ hands: [[c('earth', 5)]], deck: [2, 3, 4, 5].map((v) => c('wind', v)), jobs: JOB('scout') });
  let r = E.apply(s, { type: 'scout' }).state;
  assert.deepEqual(ids(E.scouted(r)), ['wind-2', 'wind-3', 'wind-4']);
  assert.throws(() => E.apply(r, { type: 'arrange', order: ['wind-2', 'wind-3'] }));
  assert.throws(() => E.apply(r, { type: 'arrange', order: ['wind-2', 'wind-3', 'wind-5'] }));
  r = E.apply(r, { type: 'arrange', order: ['wind-4', 'wind-2', 'wind-3'] }).state;
  assert.deepEqual(ids(r.deck), ['wind-4', 'wind-2', 'wind-3', 'wind-5']); assert.equal(r.phase, 'play');
});

test('능력 충전 단위를 졸개/장군/마왕으로 바꿀 수 있음', () => {
  const s = setup({ hands: [[c('earth', 5), c('fire', 2)]], jobs: JOB('mage') });
  s.rules.abilityPer = 'tier'; s.players[0].used = 'minion';
  assert.equal(E.canUseAbility(s), false);
  s.enemyIndex = 3; assert.equal(E.canUseAbility(s), true);
});

test('마왕을 처치하면 승리', () => {
  const s = play(setup({ hands: [[c('earth', 9)]], suit: 'fire', hp: 5, enemyIndex: 6 }), c('earth', 9)).state;
  assert.equal(s.result, 'win'); assert.equal(s.phase, 'over');
});

test('원본 state를 바꾸지 않음', () => {
  const s = E.createGame(CONFIG, { seed: 3 });
  const before = JSON.stringify(s);
  E.apply(s, { type: 'play', cards: [s.players[s.turn].hand[0].id] });
  assert.equal(JSON.stringify(s), before);
});

test('무작위 3000판: 카드가 사라지거나 늘지 않고 반드시 끝남', () => {
  let seed = 12345;
  const r = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let g = 0; g < 3000; g++) {
    const n = 3 + (g % 3);
    let s = E.createGame(CONFIG, { players: n, seed: g });
    const base = 40 + CONFIG.players[n].wilds;
    let steps = 0;
    while (s.phase !== 'over') {
      assert.ok(++steps < 2000, '끝나지 않는 판');
      const hand = s.players[s.turn].hand;
      let a;
      if (s.phase === 'play') {
        const job = s.players[s.turn].job;
        const to = s.players.findIndex((_, i) => E.canReceive(s, i));
        if (E.canUseAbility(s) && r() < 0.5) {
          a = job === 'scout' ? { type: 'scout' } : job === 'commander' ? { type: 'give', card: hand[0].id, player: to }
            : hand[0].kind === 'wild' ? { type: 'play', cards: [hand[0].id] } : { type: 'play', cards: [hand[0].id], suit: E.SUITS[Math.floor(r() * 4)] };
        } else a = hand.length && (r() < 0.9 || !E.canPass(s)) ? { type: 'play', cards: [hand[Math.floor(r() * hand.length)].id] } : { type: 'pass' };
      } else if (s.phase === 'defend') {
        const pickd = []; let t = 0;
        t += E.defenseBonus(s, s.turn);
        for (const x of hand) { if (t >= E.attackOf(E.enemyOf(s))) break; pickd.push(x.id); t += x.value; }
        a = { type: 'defend', cards: pickd };
      } else if (s.phase === 'chooseNext') a = { type: 'chooseNext', player: Math.floor(r() * n) };
      else if (s.phase === 'scout') a = { type: 'arrange', order: ids(E.scouted(s)).reverse() };
      else a = { type: 'revive' };
      s = E.apply(s, a).state;
      const all = [...s.deck, ...s.discard, ...s.played, ...s.players.flatMap((p) => p.hand)];
      const beaten = s.enemies.filter((e) => e.outcome && e.tier !== 'boss').length;
      assert.equal(all.length, base + beaten);
      assert.equal(new Set(ids(all)).size, all.length);
      s.players.forEach((p) => assert.ok(p.hand.length <= s.rules.handLimit));
    }
  }
});
