/* 별빛 원정대 - 설정 파일
 * 밸런스를 바꿀 때는 이 파일의 숫자만 고치면 됩니다.
 * 고친 값은 "새 게임"부터 적용됩니다.
 */
(function (root) {
  const CONFIG = {
    version: '0.3.0',

    // 속성. beats: 이 속성이 이기는 속성 (물 > 불 > 바람 > 땅 > 전기 > 물)
    // effect 는 특수 카드에 붙는 추가 효과입니다.
    suits: {
      water:    { name: '물',   beats: 'fire',     effect: '회복', text: '버린 카드를 뽑기 더미로' },
      fire:     { name: '불',   beats: 'wind',     effect: '폭발', text: '피해 2배' },
      wind:     { name: '바람', beats: 'earth',    effect: '순풍', text: '나부터 돌아가며 카드 뽑기' },
      earth:    { name: '땅',   beats: 'electric', effect: '방벽', text: '적 공격력 낮추기 (계속)' },
      electric: { name: '전기', beats: 'water',    effect: '감전', text: '이번 반격 절반' },
    },
    affinity: { strong: 1.5, weak: 0.5 }, // 유리한 상성 / 불리한 상성 피해 배수 (합계의 소수점은 올림)
    fireMultiplier: 2,    // 폭발: 피해 배수
    stunMultiplier: 0.5,  // 감전: 이번 반격 배수 (소수점은 버림)
    immunity: true,       // 적에게 자기 속성의 추가 효과가 안 통하는 규칙

    // 덱: 속성마다 들어가는 카드의 숫자
    deck: {
      normal:  [3, 5, 7, 8, 10], // 일반 카드: 속성만
      special: [4, 6, 8, 9, 10], // 특수 카드: 속성 + 추가 효과
      ally:    [1, 1],           // 동료 카드: 동료 차례에만, 한 사람이 한 장씩
    },
    // 스킬 카드: 장수는 아래 players 에서 인원별로 정합니다.
    skills: {
      wild: { name: '별빛', text: '적의 면역을 풀고, 반격 없이 다음 차례를 정하기' },
    },
    sameNumberLimit: null, // 같은 숫자를 함께 낼 때 합의 한도 (null 이면 제한 없음)

    // 적 단계: 위에서부터 차례대로 나옵니다. (count 적 수, 최대 5 / value 포섭했을 때 카드 값)
    tiers: [
      { id: 'minion',  name: '졸개', count: 3, value: 10 },
      { id: 'general', name: '장군', count: 3, value: 15 },
      { id: 'boss',    name: '마왕', count: 1, value: 0 },
    ],

    // tests/simulate.js 로 세 인원 모두 승률 70% 안팎에 맞춘 값. 어려우면 atk를 1~2씩 낮추세요.
    // 인원별: 손패 수, 스킬 카드 장수, 체력과 공격력 [졸개, 장군, 마왕]
    players: {
      3: { hand: 6, skills: { wild: 2 }, hp: [15, 22, 35], atk: [7, 11, 14] },
      4: { hand: 5, skills: { wild: 2 }, hp: [15, 22, 35], atk: [7, 11, 14] },
      5: { hand: 5, skills: { wild: 3 }, hp: [18, 28, 45], atk: [7, 12, 16] },
    },
    defaultPlayers: 4,
    reviveTokens: 1,      // 부활 토큰 수 (팀 전체 공용)

    // 직업: 시작할 때 겹치지 않게 무작위로 받습니다. active 는 직접 쓰는 능력
    jobs: {
      knight:    { name: '기사',     text: '내가 막을 때 방어 +2', bonus: 2 },
      guardian:  { name: '수호자',   text: '동료가 막을 때 방어 +1', bonus: 1 },
      cleric:    { name: '성직자',   text: '물 회복 +2', bonus: 2 },
      rogue:     { name: '도적',     text: '2까지 넘쳐도 포섭', over: 2 },
      archer:    { name: '궁수',     text: '불리한 상성에도 피해가 줄지 않음' },
      hunter:    { name: '사냥꾼',   text: '유리한 상성의 피해가 2배', strong: 2 },
      smith:     { name: '대장장이', text: '일반 카드 1장마다 피해 +2', bonus: 2 },
      bard:      { name: '음유시인', text: '내가 낸 동료 카드의 값 +3', bonus: 3 },
      mage:      { name: '마법사',   text: '이번에 낼 카드의 속성 바꾸기', active: true },
      shaman:    { name: '주술사',   text: '적의 속성 바꾸기', active: true },
      commander: { name: '지휘관',   text: '동료에게 카드 1장 주기', active: true },
      scout:     { name: '정찰병',   text: '다음 카드 3장을 보고 순서 바꾸기', active: true, look: 3 },
      alchemist: { name: '연금술사', text: '카드 1장을 버리고 새로 1장 뽑기', active: true, draw: 1 },
      gambler:   { name: '도박사',   text: '손패를 모두 버리고 같은 수만큼 뽑기', active: true },
    },
    abilityPer: 'enemy',  // 직접 쓰는 능력의 충전: 'enemy' 적마다 1회 / 'tier' 졸개·장군·마왕마다 1회

    secondsPerTurn: 50,   // 예상 시간 계산용 (한 차례에 걸리는 시간)

    // 적 이름 (단계 → 속성)
    enemyNames: {
      minion:  { fire: '불길 망령', water: '심해 어인', wind: '돌풍 하피', earth: '모래 전갈', electric: '번개 늑대' },
      general: { fire: '용암 비룡', water: '해일의 해룡', wind: '폭풍 그리핀', earth: '바위 거인', electric: '뇌운 가고일' },
      boss:    { fire: '마왕 그믐', water: '마왕 그믐', wind: '마왕 그믐', earth: '마왕 그믐', electric: '마왕 그믐' },
    },
  };

  root.SE_CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
