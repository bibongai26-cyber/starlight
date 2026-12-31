/* 별빛 원정대 - 무엇을 누구에게 보낼지 (순수 함수)
 * 큰 화면(방장)만 전체 state를 갖고, 다른 기기에는 아래 두 가지만 보냅니다.
 *   publicView  모두가 볼 수 있는 정보. 손패, 뽑기 더미, 난수, 아직 안 나온 적의 속성은 빠짐
 *   privateView 한 기기만 볼 수 있는 정보. 맡은 자리의 손패(와 정찰병이 보는 카드). 테스트 플레이만 자리가 여럿
 * 다른 사람이 보탠 동료 카드는 숫자 카드인지 효과 카드인지만 알린다 (말하기 규칙: 숫자와 효과는 비밀)
 *   clientState 두 가지를 합쳐 엔진의 preview 등을 쓸 수 있는 모양으로 되돌림. 모르는 카드는 빈 카드
 */
(function (root) {
  const E = root.SE_ENGINE || (typeof require !== 'undefined' ? require('./engine.js') : null);

  /** 차례인 사람이 혼자서는 못 막아 동료 카드가 필요한지 */
  function needHelp(state) {
    if (state.phase !== 'defend') return false;
    const { hand } = state.players[state.turn];
    return !hand.some(E.isStar) && E.guardValue(hand) + E.defenseBonus(state, state.turn) < E.counterOf(state);
  }

  /** 합체에 낼 카드를 이미 고른 사람들 */
  const teamDone = (state) => (state.team ? state.team.done || state.team.need.filter((i) => state.team.cards[i]) : []);

  /** 보태겠다고 내놓은 동료 카드에서 모두에게 보일 것만: [{ player, type: 'number' | 'effect' }] */
  const hideOffers = (offers) => offers.map(({ player, card }) => ({ player, type: card.suit ? 'number' : 'effect' }));

  /** extra.offers 는 [{ player, card }]. 카드는 빼고 보낸다 */
  function publicView(state, extra) {
    const { rules, enemyIndex, turn, phase, crisis, passStreak, combo, back, blocked, assisted, reviveTokens, teamTokens, result, stats, schema } = state;
    return {
      ...extra, offers: hideOffers(extra.offers || []), schema, rules, enemyIndex, turn, phase, crisis, passStreak, combo, back, blocked, assisted, reviveTokens, teamTokens, result, stats,
      canTeam: E.canTeam(state),
      rest: state.rest, // 쉼터에서 고른 것은 모두에게 보인다
      team: state.team && { block: state.team.block, need: state.team.need, done: teamDone(state) }, // 누가 골랐는지만. 무슨 카드인지는 비밀
      stolen: state.stolen && { player: state.stolen.player },
      players: state.players.map((p) => ({ name: p.name, job: p.job, used: p.used, count: p.hand.length })),
      deck: state.deck.length, discard: state.discard.length,
      enemies: state.enemies.map((e, i) => (i <= enemyIndex ? e : { tier: e.tier, rest: e.rest, outcome: null })),
      needHelp: needHelp(state),
    };
  }

  /** 이번 행동으로 손을 떠난 카드들의 id. 부메랑으로 돌아올 카드도 연출이 끝날 때까지는 떠나 있다 */
  const goneCards = (events) => events.flatMap((e) => [...(e.type === 'play' || e.type === 'defend' ? [...e.cards, ...e.assists.map((h) => h.card)] : []), ...(e.type === 'strike' || e.type === 'wall' ? e.picks.map((h) => h.card) : [])]).map((c) => c.id);

  /** gone: 큰 화면의 연출이 끝나기 전에 손패에서 먼저 뺄 카드 id */
  function privateView(state, seats, offers, gone) {
    const mine = (i) => seats.includes(Number(i));
    const left = (hand) => (gone ? hand.filter((c) => !gone.includes(c.id)) : hand);
    return {
      seats, team: state.team ? Object.fromEntries(Object.entries(state.team.cards).filter(([i]) => mine(i))) : {},
      stolen: state.stolen && mine(state.stolen.player) ? state.stolen : null,
      offers: Object.fromEntries((offers || []).filter((o) => mine(o.player)).map((o) => [o.player, o.card.id])),
      hands: Object.fromEntries(seats.map((i) => [i, left(state.players[i].hand)])), scout: seats.includes(state.turn) ? E.scouted(state) : [],
    };
  }

  const unknown = (n) => Array.from({ length: Math.max(0, n) }, (_, i) => ({ id: `?${i}`, kind: 'hidden', suit: null, value: 0 }));

  function clientState(pub, priv) {
    return {
      ...pub, played: [],
      offers: pub.offers.map((o) => ({ ...o, id: priv.offers[o.player] || null })), // id 는 내가 맡은 자리만
      team: pub.team && { ...pub.team, cards: priv.team },
      stolen: priv.stolen || pub.stolen,
      deck: [...priv.scout, ...unknown(pub.deck - priv.scout.length)],
      discard: unknown(pub.discard),
      players: pub.players.map((p, i) => {
        if (priv.hands[i]) return { ...p, hand: priv.hands[i] };
        return { ...p, hand: unknown(p.count) };
      }),
    };
  }

  const api = { publicView, privateView, clientState, needHelp, teamDone, hideOffers, goneCards };
  root.SE_SYNC = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
