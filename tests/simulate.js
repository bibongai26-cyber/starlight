/* 밸런스 자동 시험
 * 실행: node tests/simulate.js [판 수]
 * 자동 플레이어는 한 수 앞만 계산합니다. 승률의 절대값보다 설정을 바꿨을 때의 변화와
 * 차례 수(플레이 시간)를 보는 용도입니다.
 */
const CONFIG = require('../js/config.js');
const E = require('../js/engine.js');

function mulberry(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const EFFECT = { fire: 1.2, water: 1.15, wind: 1.4, earth: 1.2, electric: 1.1 };
function worth(c) {
  if (c.kind === 'skill') return 7;
  if (c.kind === 'ally') return 3.5;
  return 1.5 + c.value * (c.kind === 'normal' ? 0.95 : EFFECT[c.suit]);
}

function subsets(hand) {
  const out = [];
  for (let m = 1; m < 1 << hand.length; m++) out.push(hand.filter((_, i) => m & (1 << i)));
  return out;
}
// 함께 낼 수 있는 모든 묶음 (한 장, 또는 같은 숫자끼리)
function sets(s) {
  const own = s.players[s.turn].hand.filter(E.usable);
  const out = own.filter((c) => c.kind === 'skill').map((c) => [c]);
  const byValue = {};
  for (const c of own) if (c.kind !== 'skill') (byValue[c.value] = byValue[c.value] || []).push(c);
  for (const group of Object.values(byValue)) out.push(...subsets(group));
  return out.filter((x) => !E.playError(s, x));
}
function bestDefense(s) {
  const need = E.counterOf(s) - E.defenseBonus(s, s.turn);
  let best = []; let cost = need <= 0 ? 0 : Infinity;
  for (const set of subsets(s.players[s.turn].hand.filter(E.usable))) {
    if (E.sum(set) < need) continue;
    const c = set.reduce((n, x) => n + worth(x), 0);
    if (c < cost) { cost = c; best = set; }
  }
  return { type: 'defend', cards: best.map((x) => x.id) };
}
function bestNext(s) {
  let who = 0; let top = -1;
  s.players.forEach((p, i) => { const v = E.guardValue(p.hand); if (v > top) { top = v; who = i; } });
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
  for (const p of s.players) { for (const x of p.hand) v += worth(x); v -= Math.max(0, 11 - E.guardValue(p.hand)) * 0.8; }
  return v + Math.min(s.deck.length, 16) * 1.3;
}
// 행동 하나를 해 보고, 반격까지 막은 뒤의 점수
function value(s, a) {
  let t = E.apply(s, a).state;
  if (t.phase === 'defend') t = E.apply(t, bestDefense(t)).state;
  return score(t) - (t.phase === 'crisis' ? 60 : 0);
}
const bestPlay = (s) => sets(s).reduce((best, x) => Math.max(best, value(s, { type: 'play', cards: x.map((c) => c.id) })), -1e7);

// 동료 카드: 보태서 좋아질 때만 한 사람씩 추가
function withAssists(s, item) {
  if (item.a.type !== 'play' || item.a.cards[0].startsWith('skill')) return item;
  let best = item;
  const used = new Set();
  for (const h of E.assistOptions(s)) {
    if (used.has(h.player)) continue;
    const a = { ...best.a, assists: [...(best.a.assists || []), { player: h.player, card: h.card.id }] };
    const v = value(s, a);
    if (v > best.v) { best = { a, v }; used.add(h.player); }
  }
  return best;
}

function choose(s, rnd, slip) {
  if (s.phase === 'crisis') return { type: 'revive' };
  if (s.phase === 'scout') return { type: 'arrange', order: E.scouted(s).sort((a, b) => worth(b) - worth(a)).map((c) => c.id) };
  if (s.phase === 'defend') return bestDefense(s);
  if (s.phase === 'chooseNext') return bestNext(s);
  const blind = { ...s, deck: s.deck.slice() }; // 뽑기 순서는 모르는 것으로
  for (let i = blind.deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [blind.deck[i], blind.deck[j]] = [blind.deck[j], blind.deck[i]]; }

  const plays = sets(s).map((x) => ({ type: 'play', cards: x.map((c) => c.id) }));
  const job = E.canUseAbility(s) && s.players[s.turn].job;
  const hand = s.players[s.turn].hand;
  const options = plays.map((a) => ({ a, v: value(blind, a) }));
  if (E.canPass(s)) options.push({ a: { type: 'pass' }, v: value(blind, { type: 'pass' }) });
  if (job === 'mage') {
    for (const a of plays) if (!a.cards[0].startsWith('skill')) for (const suit of E.suitsOf(s)) options.push({ a: { ...a, suit }, v: value(blind, { ...a, suit }) - 4 });
  }
  // 능력을 먼저 쓰고 이어서 낼 수 있는 가장 좋은 카드까지 본다
  const then = (a, cost) => { const t = E.apply(blind, a).state; options.push({ a, v: (t.phase === 'play' ? bestPlay(t) : -1e5) - cost }); };
  if (job === 'commander') s.players.forEach((_, i) => { if (E.canReceive(s, i)) hand.forEach((c) => then({ type: 'give', card: c.id, player: i }, 2)); });
  if (job === 'shaman') for (const suit of E.suitsOf(s)) if (suit !== E.enemyOf(s).suit) then({ type: 'hex', suit }, 4);
  if (job === 'alchemist') hand.forEach((c) => then({ type: 'brew', card: c.id }, 1));
  if (job === 'gambler') then({ type: 'gamble' }, 3);

  options.sort((x, y) => y.v - x.v);
  const ranked = [...options.slice(0, 6).map((o) => withAssists(blind, o)), ...options.slice(6)].sort((x, y) => y.v - x.v);
  // 정찰병: 순풍으로 뽑기 직전에 순서를 정한다
  if (job === 'scout' && ranked[0].a.cards && E.preview(s, ranked[0].a.cards, ranked[0].a).active?.includes('wind')) return { type: 'scout' };
  const k = rnd() < slip ? Math.min(ranked.length, 4) : 1; // 가끔 차선책을 고름
  return ranked[Math.floor(rnd() * k)].a;
}

function playOne(config, players, seed, slip, jobs) {
  const rnd = mulberry(seed * 7919 + 13);
  let s = E.createGame(config, { players, seed, jobs });
  while (s.phase !== 'over') s = E.apply(s, choose(s, rnd, slip)).state;
  return s;
}
function run(config, players, games, slip, jobs, from = 0) {
  const r = { win: 0, turns: 0, dmg: 0, rec: 0, winTurns: 0, reach: {}, byJob: {} };
  for (let g = from; g < from + games; g++) {
    const s = playOne(config, players, g + 1, slip, jobs);
    const won = s.result === 'win';
    for (const p of s.players) if (p.job) { const j = r.byJob[p.job] || (r.byJob[p.job] = [0, 0]); j[1]++; if (won) j[0]++; }
    if (won) { r.win++; r.winTurns += s.stats.turns; } else { const t = E.enemyOf(s).tierName; r.reach[t] = (r.reach[t] || 0) + 1; }
    r.turns += s.stats.turns; r.dmg += s.stats.damage; r.rec += s.stats.recruited;
  }
  const min = (t) => ((t * config.secondsPerTurn) / 60).toFixed(1);
  return {
    '인원': players, '승률': `${((100 * r.win) / games).toFixed(0)}%`,
    '이긴 판 차례': r.win ? (r.winTurns / r.win).toFixed(1) : '-', '이긴 판 시간(분)': r.win ? min(r.winTurns / r.win) : '-',
    '차례당 피해': (r.dmg / r.turns).toFixed(1), '포섭': (r.rec / games).toFixed(1),
    '진 곳': config.tiers.map((t) => `${t.name} ${Math.round((100 * (r.reach[t.name] || 0)) / games)}%`).join(' '),
    jobs: Object.keys(config.jobs).filter((j) => r.byJob[j]).map((j) => `${config.jobs[j].name} ${Math.round((100 * r.byJob[j][0]) / r.byJob[j][1])}`).join(' '),
  };
}
module.exports = { run };

if (require.main === module) {
  const games = Number(process.argv[2]) || 300;
  for (const [label, slip] of [['가끔 실수 (밸런스 기준)', 0.35], ['꼼꼼하게', 0]]) {
    console.log(`\n[${label}] ${games}판`);
    const rows = Object.keys(CONFIG.players).map((n) => run(CONFIG, Number(n), games, slip));
    console.table(rows.map(({ jobs, ...rest }) => rest));
    console.log('직업별 승률'); rows.forEach((r) => console.log(` ${r['인원']}명: ${r.jobs}`));
  }
}
