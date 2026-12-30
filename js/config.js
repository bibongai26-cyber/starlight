/* 별빛 원정대 - 설정 파일
 * 밸런스를 바꿀 때는 이 파일의 숫자만 고치면 됩니다.
 * 고친 값은 "새 게임"부터 적용됩니다.
 */
(function (root) {
  const CONFIG = {
    version: '0.2.0 (2단계)',

    // 적 단계: 위에서부터 차례대로 나옵니다. (count 적 수, 최대 4 / value 포섭했을 때 카드 값)
    tiers: [
      { id: 'minion',  name: '졸개', count: 3, value: 10 },
      { id: 'general', name: '장군', count: 3, value: 15 },
      { id: 'boss',    name: '마왕', count: 1, value: 0 },
    ],

    // tests/simulate.js 로 세 인원 모두 승률 70% 안팎에 맞춘 값. 어려우면 atk를 1~2씩 낮추세요.
    // 인원별 난이도: 손패 수, 만능 카드 수, 체력과 공격력 [졸개, 장군, 마왕]
    players: {
      3: { hand: 6, wilds: 1, hp: [15, 22, 35], atk: [9, 18, 25] },
      4: { hand: 5, wilds: 2, hp: [15, 22, 35], atk: [9, 15, 21] },
      5: { hand: 5, wilds: 3, hp: [15, 22, 35], atk: [9, 16, 21] },
    },
    defaultPlayers: 4,

    // 직업: 시작할 때 겹치지 않게 무작위로 받습니다. active 는 직접 쓰는 능력
    jobs: {
      knight:    { name: '기사',   text: '방어 +2', bonus: 2 },
      cleric:    { name: '성직자', text: '물 회복 +2', bonus: 2 },
      rogue:     { name: '도적',   text: '2까지 넘쳐도 포섭', over: 2 },
      mage:      { name: '마법사', text: '낸 카드 속성 바꾸기', active: true },
      commander: { name: '지휘관', text: '동료에게 카드 1장 주기', active: true },
      scout:     { name: '정찰병', text: '다음 카드 3장 보고 순서 바꾸기', active: true, look: 3 },
    },
    abilityPer: 'enemy',  // 직접 쓰는 능력의 충전: 'enemy' 적마다 1회 / 'tier' 졸개·장군·마왕마다 1회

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
