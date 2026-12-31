/* 밸런스 자동 시험
 * 실행: node tests/simulate.js [판 수]   길이(적의 수)마다, 인원마다 그만큼씩
 * 자동 플레이어는 한 수 앞만 계산합니다. 승률의 절대값보다 설정을 바꿨을 때의 변화와
 * 차례 수(플레이 시간)를 보는 용도입니다.
 */
const CONFIG = require('../js/config.js');
const E = require('../js/engine.js');

function mulberry(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const EFFECT = { heal: 1, draw: 5, weaken: 4, combo: 2.5, taunt: 1.5 };
function worth(c) {
  if (c.kind === 'skill') return 7;
  if (c.kind === 'ally') return c.effect ? 1 + EFFECT[c.effect] : 1.5 + c.value;
  return 1.5 + c.value * 0.95 + (EFFECT[c.effect] || 0);
}

function subsets(hand) {
  const out = [];
  for (let m = 1; m < 1 << hand.length; m++) out.push(hand.filter((_, i) => m & (1 << i)));
  return out;
}
// 함께 낼 수 있는 모든 묶음 (한 장, 또는 같은 숫자끼리, 거기에 스킬 카드 한 장을 얹은 것)
function sets(s) {
  const own = s.players[s.turn].hand.filter(E.usable);
  const out = own.filter((c) => c.kind === 'skill').map((c) => [c]);
  const byValue = {};
  for (const c of own) if (c.kind !== 'skill') (byValue[c.value] = byValue[c.value] || []).push(c);
  for (const group of Object.values(byValue)) out.push(...subsets(group));
  const skills = own.filter((c, i) => c.kind === 'skill' && own.findIndex((x) => x.skill === c.skill) === i);
  const plain = out.filter((x) => x[0].kind !== 'skill');
  for (const k of skills) out.push(...plain.map((x) => [...x, k]));
  return out.filter((x) => !E.playError(s, x));
}
// 막기: 가장 아깝지 않은 조합. 동료 카드는 한 장까지, 그래도 안 되면 여러 장까지 찾는다
function bestDefense(s) {
  const own = [[], ...subsets(s.players[s.turn].hand.filter(E.usable))].map((set) => ({ set, sum: E.sum(set), cost: set.reduce((n, x) => n + worth(x), 0) }));
  const bonus = E.defenseBonus(s, s.turn);
  const atk = E.counterOf(s);
  const options = E.assistOptions({ ...s, phase: 'defend' });
  const bard = (h) => s.players[h.player].job === 'bard';
  const room = s.players.filter((p, i) => i !== s.turn && p.hand.length < s.rules.handLimit).length + 1;
  let best = null;
  const tryWith = (help) => {
    let got = bonus; let size = 0; let cost = 0; const fx = {};
    for (const h of help) {
      if (h.card.suit) { const v = h.card.value + (bard(h) ? s.rules.jobs.bard.bonus : 0); size += v; got += v; } else fx[h.card.effect] = (fx[h.card.effect] || 0) + (bard(h) ? s.rules.jobs.bard.times : 1);
      cost += worth(h.card);
    }
    for (const o of own) {
      const total = o.sum + size;
      const need = Math.max(0, atk - (fx.weaken || 0) * s.rules.weaken);
      if (o.sum + got < need) continue;
      const gain = Math.min((fx.weaken || 0) * s.rules.weaken, atk) * 1.6 + (fx.draw || 0) * Math.min(room, s.deck.length) * 1.4 + (fx.heal ? Math.min(total, s.discard.length) * 0.7 : 0);
      const c = o.cost + cost - gain;
      if (!best || c < best.c) best = { c, a: { type: 'defend', cards: o.set.map((x) => x.id), assists: help.map((h) => ({ player: h.player, card: h.card.id })) } };
    }
  };
  tryWith([]);
  for (const h of options) tryWith([h]);
  if (!best) {
    let combos = [[]];
    for (const h of options) combos = combos.flatMap((l) => (l.some((q) => q.player === h.player) ? [l] : [l, [...l, h]]));
    combos.filter((l) => l.length > 1).forEach(tryWith);
  }
  return best ? best.a : { type: 'defend', cards: [] }; // 모두 도와도 못 막으면 그대로 쓰러진다
}
// 합체 방어: 모두가 낼 카드 조합 중 가장 아깝지 않게 다 막는 것, 그게 안 되면 가장 많이 막는 것. 가끔 서로 맞추지 못하고 아무거나 낸다
function blockPicks(s, rnd, slip) {
  const options = s.players.map((p, player) => p.hand.filter((card) => E.teamCard(s, player, card)).map((card) => ({ player, card, cost: worth(card) }))).filter((l) => l.length);
  const need = E.counterOf(s) - E.defenseBonus(s, s.turn);
  let list = [[]];
  for (const o of options) list = list.flatMap((l) => (rnd() < slip ? [[...l, o[Math.floor(rnd() * o.length)]]] : o.map((x) => [...l, x])));
  let full = null; let most = null; let thrift = null;
  for (const l of list) {
    const d = E.teamBlock(s, l); const k = l.reduce((n, x) => n + x.cost, 0);
    if (d >= need && (!full || k < full.k)) full = { l, k };
    if (!most || d > most.d || (d === most.d && k < most.k)) most = { l, d, k };
    if (!thrift || d * 1.3 - k > thrift.v) thrift = { l, v: d * 1.3 - k };
  }
  return [full, most, thrift].filter(Boolean).map((x) => x.l);
}
const afterBlock = (s, picks) => { const t = strike(s, picks); return t.phase === 'defend' ? E.apply(t, bestDefense(t)).state : t; };
/** 혼자(와 동료 카드로) 막기와 합체 방어 중 나은 쪽 */
function chooseDefense(s, rnd, slip) {
  const a = bestDefense(s);
  if (!E.canTeam(s)) return a;
  const worthOf = (t) => settle(t);
  let best = { a, v: worthOf(E.apply(s, a).state) };
  for (const picks of blockPicks(s, rnd, slip)) { const v = worthOf(afterBlock(s, picks)); if (v > best.v) best = { a: { type: 'strike', picks }, v }; }
  return best.a;
}
function bestNext(s) {
  let who = 0; let most = -1;
  s.players.forEach((p, i) => { const v = E.guardValue(p.hand); if (v > most) { most = v; who = i; } });
  return { type: 'chooseNext', player: who };
}
function score(s) {
  if (s.result === 'win') return 1e6;
  if (s.result === 'lose') return -1e6;
  let v = s.reviveTokens * 45 + s.teamTokens * 14;
  s.enemies.forEach((e, i) => {
    v += 1.35 * (e.maxHp - Math.max(0, e.hp));
    if (e.outcome) v += 14 + (e.outcome === 'recruited' ? 8 : 0);
    if (i === s.enemyIndex) v += 2.2 * Math.min(e.weakened, e.baseAtk) * Math.min(1, e.hp / 12) ;
  });
  for (const p of s.players) { for (const x of p.hand) v += worth(x); v -= Math.max(0, 11 - E.guardValue(p.hand)) * 0.8; }
  return v + Math.min(s.deck.length, 16) * 1.3;
}
const top = (list) => list.reduce((best, x) => (x.v > best.v ? x : best));
// 도발: 받아서 가장 덜 아픈 사람
const bestTaunt = (s) => top(s.players.map((_, player) => ({ a: { type: 'taunt', player }, v: settle(E.apply(s, { type: 'taunt', player }).state) }))).a;
// 반격까지 막은 뒤의 점수. 연격이면 그만 내거나 한 번 더 내는 것 중 좋은 쪽
function settle(t, deep) {
  if (t.phase === 'taunt') t = E.apply(t, bestTaunt(t)).state;
  if (t.phase === 'defend') t = E.apply(t, bestDefense(t)).state;
  if (t.phase === 'play' && t.combo) {
    const next = [{ type: 'pass' }, ...(deep ? [] : sets(t).map((x) => ({ type: 'play', cards: x.map((c) => c.id) })))];
    return Math.max(...next.map((a) => settle(E.apply(t, a).state, true)));
  }
  return score(t) - (t.phase === 'crisis' ? 60 : 0) + (t.phase === 'chooseNext' ? 2 : 0);
}
const value = (s, a) => settle(E.apply(s, a).state);
const bestPlay = (s) => sets(s).reduce((best, x) => Math.max(best, value(s, { type: 'play', cards: x.map((c) => c.id) })), -1e7);

// 동료 카드: 보태서 좋아질 때만 한 사람씩 추가
function withAssists(s, item) {
  if (item.a.type !== 'play' || item.a.cards.every((id) => id.startsWith('skill'))) return item;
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

// 합체 공격: 사람마다 1장. 가끔 실수하는 사람은 서로 맞추지 못하고 아무거나 낸다
const strike = (s, picks) => {
  let t = E.apply(s, { type: 'team' }).state;
  for (const { player, card } of picks) t = E.apply(t, { type: 'join', player, card: card.id }).state;
  return E.apply(t, { type: 'strike' }).state;
};
function teamPicks(s, rnd, slip) {
  const options = s.players.map((p, player) => p.hand.filter((card) => E.teamCard(s, player, card)).map((card) => ({ player, card, cost: worth(card) }))).filter((l) => l.length);
  const { hp } = E.enemyOf(s);
  const power = (picks) => E.teamDamage(s, picks);
  let list = [[]];
  for (const o of options) list = list.flatMap((l) => (rnd() < slip ? [[...l, o[Math.floor(rnd() * o.length)]]] : o.map((x) => [...l, x])));
  let best = null; let kill = null; let exact = null;
  const cost = (l) => l.reduce((n, x) => n + x.cost, 0);
  for (const l of list) {
    const d = power(l); const k = cost(l);
    if (d === hp && (!exact || k < exact.k)) exact = { l, k };
    if (d >= hp && (!kill || k < kill.k)) kill = { l, k };
    if (!best || d * 1.3 - k > best.k) best = { l, k: d * 1.3 - k };
  }
  return [exact, kill, best].filter(Boolean).map((x) => x.l);
}

// 쉼터: 손패가 많이 빈 사람은 채우고, 나머지는 둘씩 부활 토큰, 남으면 스킬 카드
function bestRest(s) {
  const player = s.players.findIndex((_, i) => !s.rest.picks[i]);
  const { handLimit } = s.rules;
  const empty = (p) => handLimit - p.hand.length;
  const others = s.players.map((p, i) => i).filter((i) => empty(s.players[i]) < 3);
  const pairs = s.reviveTokens < 2 ? others.length - (others.length % 2) : 0;
  const at = others.indexOf(player);
  return { type: 'rest', player, pick: at < 0 ? 'hand' : at < Math.min(2, pairs) ? 'token' : 'skill' };
}

function choose(s, rnd, slip) {
  if (s.phase === 'rest') return bestRest(s);
  if (s.phase === 'crisis') return { type: 'revive' };
  if (s.phase === 'scout') return { type: 'arrange', order: E.scouted(s).sort((a, b) => worth(b) - worth(a)).map((c) => c.id) };
  if (s.phase === 'defend') return chooseDefense(s, rnd, slip);
  if (s.phase === 'chooseNext') return bestNext(s);
  if (s.phase === 'taunt') return bestTaunt(s);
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

  if (E.canTeam(s)) for (const picks of teamPicks(blind, rnd, slip)) options.push({ a: { type: 'strike', picks }, v: settle(strike(blind, picks)) });

  options.sort((x, y) => y.v - x.v);
  const ranked = [...options.slice(0, 6).map((o) => withAssists(blind, o)), ...options.slice(6)].sort((x, y) => y.v - x.v);
  // 정찰병: 보급으로 뽑기 직전에 순서를 정한다
  if (job === 'scout' && ranked[0].a.cards && E.preview(s, ranked[0].a.cards, ranked[0].a).active?.includes('draw')) return { type: 'scout' };
  const k = rnd() < slip ? Math.min(ranked.length, 4) : 1; // 가끔 차선책을 고름
  return ranked[Math.floor(rnd() * k)].a;
}

function playOne(config, players, seed, slip, length, r = {}) {
  const rnd = mulberry(seed * 7919 + 13);
  let s = E.createGame(config, { players, seed, length });
  while (s.phase !== 'over') {
    const a = choose(s, rnd, slip);
    if (a.type === 'strike' && s.phase === 'defend') r.walls++;
    if (a.type === 'revive') r.falls++;
    if (!s.deck.length) r.dry++;
    if (a.type === 'strike') s = strike(s, a.picks); else s = E.apply(s, a).state;
  }
  return s;
}
function run(config, players, games, slip, length, from = 0) {
  const r = { walls: 0, falls: 0, dry: 0, win: 0, turns: 0, dmg: 0, rec: 0, winTurns: 0, reach: {}, byJob: {} };
  for (let g = from; g < from + games; g++) {
    const s = playOne(config, players, g + 1, slip, length, r);
    const won = s.result === 'win';
    for (const p of s.players) if (p.job) { const j = r.byJob[p.job] || (r.byJob[p.job] = [0, 0]); j[1]++; if (won) j[0]++; }
    if (won) { r.win++; r.winTurns += s.stats.turns; } else { const t = E.enemyOf(s).tierName; r.reach[t] = (r.reach[t] || 0) + 1; }
    r.turns += s.stats.turns; r.dmg += s.stats.damage; r.rec += s.stats.recruited;
  }
  const min = (t) => ((t * config.secondsPerTurn) / 60).toFixed(1);
  return {
    '적': length || '5~10', '인원': players, '승률': `${((100 * r.win) / games).toFixed(0)}%`,
    '이긴 판 차례': r.win ? (r.winTurns / r.win).toFixed(1) : '-', '이긴 판 시간(분)': r.win ? min(r.winTurns / r.win) : '-',
    '차례당 피해': (r.dmg / r.turns).toFixed(1), '포섭': (r.rec / games).toFixed(1), '합체 방어': (r.walls / games).toFixed(1), '부활': (r.falls / games).toFixed(1),
    '진 곳': Object.values(config.tiers).map((t) => `${t.name} ${Math.round((100 * (r.reach[t.name] || 0)) / games)}`).join(' '),
    raw: { win: r.win / games, reach: r.reach, dry: r.dry / games, minutes: (r.winTurns / Math.max(1, r.win) * config.secondsPerTurn) / 60 },
    jobs: Object.keys(config.jobs).filter((j) => r.byJob[j]).map((j) => `${config.jobs[j].name} ${Math.round((100 * r.byJob[j][0]) / r.byJob[j][1])}`).join(' '),
  };
}
module.exports = { run };

if (require.main === module) {
  const games = Number(process.argv[2]) || 300;
  for (const [label, slip] of [['가끔 실수 (밸런스 기준)', 0.35], ['꼼꼼하게', 0]]) {
    console.log(`\n[${label}] ${games}판씩`);
    const rows = Object.keys(CONFIG.players).flatMap((n) => Object.keys(CONFIG.paths).map((len) => run(CONFIG, Number(n), games, slip, Number(len))));
    console.table(rows.map(({ jobs, raw, ...rest }) => rest));
    if (slip) { console.log('직업별 승률 (길이는 무작위)'); for (const n of Object.keys(CONFIG.players)) console.log(` ${n}명: ${run(CONFIG, Number(n), games * 4, slip).jobs}`); }
  }
}
