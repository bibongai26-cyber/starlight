/* 밸런스 자동 시험
 * 실행: node tests/simulate.js [판 수]
 * 자동 플레이어는 자기 손패만 보고 한 수 앞만 계산합니다. 승률의 절대값보다
 * 설정을 바꿨을 때의 변화와 차례 수(플레이 시간)를 보는 용도입니다.
 */
const CONFIG = require('../js/config.js');
const E = require('../js/engine.js');

function mulberry(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const WEIGHT = { fire: 1, water: 1.1, wind: 1.25, earth: 1.15 };
const worth = (card) => card.kind === 'wild' ? 7 : 1.5 + card.value * (WEIGHT[card.suit] || 1);

function subsets(hand) {
  const out = [];
  for (let m = 1; m < 1 << hand.length; m++) out.push(hand.filter((_, i) => m & (1 << i)));
  return out;
}
function bestDefense(s) {
  const need = E.attackOf(E.enemyOf(s)) - E.defenseBonus(s, s.turn);
  let best = []; let cost = need <= 0 ? 0 : Infinity;
  for (const set of subsets(s.players[s.turn].hand)) {
    if (E.sum(set) < need) continue;
    const c = set.reduce((n, x) => n + worth(x), 0);
    if (c < cost) { cost = c; best = set; }
  }
  return { type: 'defend', cards: best.map((x) => x.id) };
}
function bestNext(s) {
  let who = 0; let top = -1;
  s.players.forEach((p, i) => { const v = E.sum(p.hand); if (v > top) { top = v; who = i; } });
  return { type: 'chooseNext', player: who };
}
function score(s) {
  if (s.result === 'win') return 1e6;
  if (s.result === 'lose') return -1e6;
  let v = s.reviveTokens * 45;
  s.enemies.forEach((e, i) => {
    v += 1.35 * (e.maxHp - Math.max(0, e.hp));
    if (e.outcome) v += 14 + (e.outcome === 'recruited' ? 8 : 0);
    if (i === s.enemyIndex) v += 2.2 * Math.min(e.shield, e.baseAtk) * Math.min(1, e.hp / 12) + (e.immune ? 0 : 3);
  });
  for (const p of s.players) { v += p.hand.reduce((n, x) => n + worth(x), 0); const lack = Math.max(0, 11 - E.sum(p.hand)); v -= lack * 0.8; }
  return v + Math.min(s.deck.length, 16) * 1.3;
}
function bestPlay(s) {
  let best = -Infinity;
  for (const x of subsets(s.players[s.turn].hand)) {
    if (E.playError(s, x)) continue;
    let t = E.apply(s, { type: 'play', cards: x.map((y) => y.id) }).state;
    if (t.phase === 'defend') t = E.apply(t, bestDefense(t)).state;
    best = Math.max(best, score(t) - (t.phase === 'crisis' ? 60 : 0));
  }
  return best;
}
function choose(s, rnd, slip) {
  if (s.phase === 'crisis') return { type: 'revive' };
  if (s.phase === 'scout') return { type: 'arrange', order: E.scouted(s).sort((a, b) => worth(b) - worth(a)).map((c) => c.id) };
  if (s.phase === 'defend') return bestDefense(s);
  if (s.phase === 'chooseNext') return bestNext(s);
  const actions = subsets(s.players[s.turn].hand).filter((x) => !E.playError(s, x)).map((x) => ({ type: 'play', cards: x.map((y) => y.id) }));
  const job = E.canUseAbility(s) && s.players[s.turn].job;
  if (job === 'mage') {
    for (const a of actions.slice()) if (!a.cards[0].startsWith('wild')) for (const suit of E.SUITS) actions.push({ ...a, suit });
  }
  if (job === 'commander') {
    s.players.forEach((_, i) => { if (E.canReceive(s, i)) s.players[s.turn].hand.forEach((c) => actions.push({ type: 'give', card: c.id, player: i })); });
  }
  if (E.canPass(s)) actions.push({ type: 'pass' });
  const blind = JSON.parse(JSON.stringify(s)); // 뽑기 순서는 모르는 것으로
  for (let i = blind.deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [blind.deck[i], blind.deck[j]] = [blind.deck[j], blind.deck[i]]; }
  const ranked = actions.map((a) => {
    let t = E.apply(blind, a).state;
    // 카드를 준 뒤에는 이어서 낼 수 있는 가장 좋은 카드까지 본다
    if (a.type === 'give') return { a, v: bestPlay(t) - 2 };
    if (t.phase === 'defend') t = E.apply(t, bestDefense(t)).state;
    return { a, v: score(t) - (t.phase === 'crisis' ? 60 : 0) - (a.suit ? 4 : 0) };
  }).sort((x, y) => y.v - x.v);
  // 정찰병: 바람으로 뽑기 직전에 순서를 정한다
  if (job === 'scout' && ranked[0].a.cards && ranked[0].a.cards.some((id) => id.startsWith('wind'))) return { type: 'scout' };
  const k = rnd() < slip ? Math.min(ranked.length, 4) : 1; // 가끔 차선책을 고름
  return ranked[Math.floor(rnd() * k)].a;
}
function playOne(config, players, seed, slip, jobs) {
  const rnd = mulberry(seed * 7919 + 13);
  let s = E.createGame(config, { players, seed, jobs });
  while (s.phase !== 'over') s = E.apply(s, choose(s, rnd, slip)).state;
  return s;
}
function run(config, players, games, slip, jobs) {
  let win = 0, turns = 0, dmg = 0, rec = 0, winTurns = 0; const reach = {}; const byJob = {};
  for (let g = 0; g < games; g++) {
    const s = playOne(config, players, g + 1, slip, jobs);
    for (const p of s.players) if (p.job) { const j = byJob[p.job] || (byJob[p.job] = [0, 0]); j[1]++; if (s.result === 'win') j[0]++; }
    if (s.result === 'win') { win++; winTurns += s.stats.turns; }
    else { const t = E.enemyOf(s).tierName; reach[t] = (reach[t] || 0) + 1; }
    turns += s.stats.turns; dmg += s.stats.damage; rec += s.stats.recruited;
  }
  const min = (t) => (t * config.secondsPerTurn / 60).toFixed(1);
  return {
    '인원': players, '승률': `${(100 * win / games).toFixed(0)}%`,
    '이긴 판 차례': win ? (winTurns / win).toFixed(1) : '-', '이긴 판 시간(분)': win ? min(winTurns / win) : '-',
    '평균 차례': (turns / games).toFixed(1), '차례당 피해': (dmg / turns).toFixed(1), '포섭': (rec / games).toFixed(1),
    '진 곳': ['졸개', '장군', '마왕'].map((t) => `${t} ${Math.round(100 * (reach[t] || 0) / games)}%`).join(' '),
    '직업별 승률': Object.keys(config.jobs).filter((j) => byJob[j]).map((j) => `${config.jobs[j].name} ${Math.round(100 * byJob[j][0] / byJob[j][1])}`).join(' '),
  };
}
module.exports = { run };
if (require.main === module) {
  const games = Number(process.argv[2]) || 300;
  for (const [label, slip] of [['가끔 실수 (밸런스 기준)', 0.35], ['꼼꼼하게', 0]]) {
    console.log(`\n[${label}] ${games}판`);
    console.table([3, 4, 5].map((n) => run(CONFIG, n, games, slip)));
  }
}
