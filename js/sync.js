/* 별빛 원정대 - 무엇을 누구에게 보낼지 (순수 함수)
 * 큰 화면(방장)만 전체 state를 갖고, 다른 기기에는 아래 두 가지만 보냅니다.
 *   publicView  모두가 볼 수 있는 정보. 손패, 뽑기 더미, 난수, 아직 안 나온 적의 속성은 빠짐
 *   privateView 한 기기만 볼 수 있는 정보. 맡은 자리의 손패(와 정찰병이 보는 카드). 테스트 플레이만 자리가 여럿
 *   clientState 두 가지를 합쳐 엔진의 preview 등을 쓸 수 있는 모양으로 되돌림. 모르는 카드는 빈 카드
 */
(function (root) {
  const E = root.SE_ENGINE || (typeof require !== 'undefined' ? require('./engine.js') : null);

  /** 차례인 사람이 혼자서는 못 막아 동료 카드가 필요한지 */
  function needHelp(state) {
    if (state.phase !== 'defend') return false;
    return E.guardValue(state.players[state.turn].hand) + E.defenseBonus(state, state.turn) < E.counterOf(state);
  }

  /** 합체 공격에 낼 카드를 이미 고른 사람들 */
  const teamDone = (state) => (state.team ? state.team.done || state.team.need.filter((i) => state.team.cards[i]) : []);

  function publicView(state, extra) {
    const { rules, enemyIndex, turn, phase, crisis, passStreak, stunned, assisted, reviveTokens, teamTokens, result, stats, schema } = state;
    return {
      ...extra, schema, rules, enemyIndex, turn, phase, crisis, passStreak, stunned, assisted, reviveTokens, teamTokens, result, stats,
      canTeam: E.canTeam(state),
      team: state.team && { need: state.team.need, done: teamDone(state) }, // 누가 골랐는지만. 무슨 카드인지는 비밀
      stolen: state.stolen && { player: state.stolen.player },
      players: state.players.map((p) => ({ name: p.name, job: p.job, used: p.used, count: p.hand.length })),
      deck: state.deck.length, discard: state.discard.length,
      enemies: state.enemies.map((e, i) => (i <= enemyIndex ? e : { tier: e.tier, tierName: e.tierName, outcome: null })),
      needHelp: needHelp(state),
    };
  }

  function privateView(state, seats) {
    const mine = (i) => seats.includes(Number(i));
    return {
      seats, team: state.team ? Object.fromEntries(Object.entries(state.team.cards).filter(([i]) => mine(i))) : {},
      stolen: state.stolen && mine(state.stolen.player) ? state.stolen : null,
      hands: Object.fromEntries(seats.map((i) => [i, state.players[i].hand])), scout: seats.includes(state.turn) ? E.scouted(state) : [],
    };
  }

  const unknown = (n) => Array.from({ length: Math.max(0, n) }, (_, i) => ({ id: `?${i}`, kind: 'hidden', suit: null, value: 0 }));

  function clientState(pub, priv) {
    const offers = pub.offers || [];
    return {
      ...pub, played: [],
      team: pub.team && { ...pub.team, cards: priv.team },
      stolen: priv.stolen || pub.stolen,
      deck: [...priv.scout, ...unknown(pub.deck - priv.scout.length)],
      discard: unknown(pub.discard),
      players: pub.players.map((p, i) => {
        if (priv.hands[i]) return { ...p, hand: priv.hands[i] };
        const shown = offers.filter((o) => o.player === i).map((o) => o.card); // 보태겠다고 내놓은 카드만 보임
        return { ...p, hand: [...shown, ...unknown(p.count - shown.length)] };
      }),
    };
  }

  const api = { publicView, privateView, clientState, needHelp, teamDone };
  root.SE_SYNC = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
