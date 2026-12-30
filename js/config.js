/* 별빛 원정대 - 설정 파일
 * 밸런스를 바꿀 때는 이 파일의 숫자만 고치면 됩니다.
 * 고친 값은 "새 게임"부터 적용됩니다.
 */
(function (root) {
  const CONFIG = {
    version: '0.1.0 (1단계)',

    // 적 단계: 위에서부터 차례대로 나옵니다.
    // count 적 수(최대 4) / hp 체력 / atk 공격력 / value 포섭했을 때 카드 값 (마왕은 처치하면 승리라 쓰지 않음)
    tiers: [
      { id: 'minion',  name: '졸개', count: 3, hp: 15, atk: 7,  value: 10 },
      { id: 'general', name: '장군', count: 3, hp: 22, atk: 11, value: 15 },
      { id: 'boss',    name: '마왕', count: 1, hp: 35, atk: 14, value: 0 },
    ],

    // 인원별 손패 수와 만능 카드 수 (5명은 아직 제안 값)
    players: {
      3: { hand: 6, wilds: 1 },
      4: { hand: 5, wilds: 2 },
      5: { hand: 4, wilds: 3 },
    },
    defaultPlayers: 4,

    reviveTokens: 1,      // 부활 토큰 수 (팀 전체 공용)
    fireMultiplier: 2,    // 불: 피해 배수
    sameNumberLimit: 10,  // 같은 숫자 여러 장을 낼 때 합의 한도

    minNumber: 2,         // 숫자 카드 최소
    maxNumber: 10,        // 숫자 카드 최대
    allyValue: 1,         // 동료 카드 값
    wildValue: 0,         // 만능 카드의 방어 값

    secondsPerTurn: 50,   // 예상 시간 계산용 (한 차례에 걸리는 시간)

    suits: {
      fire:  { name: '불',   effect: '피해 2배' },
      water: { name: '물',   effect: '버린 더미 회복' },
      wind:  { name: '바람', effect: '카드 뽑기' },
      earth: { name: '땅',   effect: '적 공격력 감소' },
    },

    // 적 이름 (단계 → 속성)
    enemyNames: {
      minion:  { fire: '심술 불씨',     water: '투덜 물방울',   wind: '딴청 회오리',   earth: '꾸벅 돌멩이' },
      general: { fire: '용암 대장 부글', water: '해일 대장 철썩', wind: '폭풍 대장 휘잉', earth: '바위 대장 쿵쿵' },
      boss:    { fire: '별을 삼킨 마왕 그믐', water: '별을 삼킨 마왕 그믐', wind: '별을 삼킨 마왕 그믐', earth: '별을 삼킨 마왕 그믐' },
    },
  };

  root.SE_CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
