/* 별빛 원정대 - 설정 파일
 * 밸런스를 바꿀 때는 이 파일의 숫자만 고치면 됩니다.
 * 고친 값은 "새 게임"부터 적용됩니다.
 */
(function (root) {
  const CONFIG = {
    version: '0.8.1',   // 올릴 때마다 바꾸고, index.html 의 ?v= 도 같게 (안 바꾸면 기기에 옛 파일이 남음)

    // 속성. beats: 이 속성이 이기는 속성 (물 > 불 > 바람 > 땅 > 전기 > 물)
    suits: {
      water:    { name: '물',   beats: 'fire' },
      fire:     { name: '불',   beats: 'wind' },
      wind:     { name: '바람', beats: 'earth' },
      earth:    { name: '땅',   beats: 'electric' },
      electric: { name: '전기', beats: 'water' },
    },
    affinity: { strong: 1.5, weak: 0.5 }, // 유리한 상성 / 불리한 상성 피해 배수 (합계의 소수점은 올림)

    // 추가 효과: 속성과 상관없이 특수 카드와 동료 효과 카드에 붙습니다. 카드 1장마다 한 번씩 일어납니다
    effects: {
      heal:  { name: '회복', text: '버린 카드를 뽑기 더미로. 함께 낸 카드의 합계만큼' },
      draw:  { name: '보급', text: '모두 카드 1장씩 뽑기', amount: 1 },
      guard: { name: '방벽', text: '이 적의 공격력 -3. 계속 남고, 겹친다', amount: 3 },
      combo: { name: '연격', text: '반격받기 전에 한 번 더 내기' },
      taunt: { name: '도발', text: '이번 반격을 받을 사람 고르기' },
    },

    // 덱
    deck: {
      // 일반 카드: 속성마다 들어가는 숫자
      normal: [3, 5, 6, 7, 8, 10],
      // 특수 카드: 속성마다 들어가는 숫자와, 전체에서 효과별 장수 (합이 특수 카드 수와 같아야 함)
      // 어느 카드에 어떤 효과가 붙는지는 매판 무작위
      special: { values: [4, 6, 8, 9, 10], effects: { heal: 3, draw: 9, guard: 6, combo: 4, taunt: 3 } },
      // 동료 카드: 다른 사람 차례에만. 일반(숫자: 장수, 속성은 골고루)과 효과(피해 없음, 효과: 장수)
      // 연격은 공격을 도울 때만 쓸 수 있고, 도발은 넣지 않습니다
      ally: { normal: { 1: 2, 2: 2, 3: 2 }, effects: { heal: 1, draw: 2, guard: 2, combo: 1 } },
    },
    // 스킬 카드: 장수는 아래 players 에서 인원별로 정합니다.
    skills: {
      wild: { name: '별빛', text: '반격 없이 다음 차례를 정하기. 다른 카드와 함께 내도 된다' },
    },

    // 적 단계: 위에서부터 차례대로 나옵니다. (count 적 수, 최대 5 / value 포섭했을 때 카드 값)
    tiers: [
      { id: 'minion',  name: '졸개', count: 3, value: 10 },
      { id: 'general', name: '장군', count: 3, value: 15 },
      { id: 'boss',    name: '마왕', count: 1, value: 0 },
    ],

    // 졸개는 매우 약하게, 장군은 평범하게, 마왕은 매우 세게. tests/simulate.js 로 승률 70% 안팎에 맞춘 값
    // 어려우면 마왕의 공격력(atk의 마지막 숫자)을 1~2씩 낮추세요.
    // 인원별: 손패 수, 스킬 카드 장수, 체력과 공격력 [졸개, 장군, 마왕]
    players: {
      3: { hand: 7, skills: { wild: 2 }, hp: [8, 20, 40], atk: [3, 8, 17] },
      4: { hand: 6, skills: { wild: 2 }, hp: [8, 20, 45], atk: [3, 9, 18] },
      5: { hand: 6, skills: { wild: 3 }, hp: [9, 22, 55], atk: [3, 10, 23] },
    },
    defaultPlayers: 4,
    reviveTokens: 1,      // 부활 토큰 수 (팀 전체 공용)

    // 합체 공격: 한 판에 쓸 수 있는 횟수. 모두 속성 카드 1장씩 동시에 낸다
    teamAttacks: 2,
    teamShare: 0.5,       // 합체 공격에서 동료들의 피해 배수 (시작한 사람은 1배)

    // 장난꾸러기: 한 판에 count명의 적(첫 적과 마왕 빼고)에게 무작위로 붙고, 그 적을 물리치면 끝난다
    // talk 는 사람이 지키는 규칙. 어기면 큰 화면의 "들켰다!"를 눌러 그 적의 공격력 +1 (적마다 maxCaught번까지)
    pranks: {
      count: 2, maxCaught: 3,
      list: {
        witch: { name: '침묵의 마녀',        text: '말 금지! 몸짓으로만', talk: true },
        clown: { name: '거꾸로 광대',        text: '뭐든지 반대로 말하기!', talk: true },
        golem: { name: '메아리 골렘',        text: '앞사람의 기술 이름을 따라 외치고, 내 기술 이름 짓기!', talk: true },
        thief: { name: '간식 도둑 고블린',   text: '차례마다 누군가의 카드 1장을 훔친다!' },
      },
    },

    // 직업: 시작할 때 겹치지 않게 무작위로 받습니다. active 는 직접 쓰는 능력
    jobs: {
      knight:    { name: '기사',     text: '내가 막을 때 방어 +2', bonus: 2 },
      guardian:  { name: '수호자',   text: '동료가 막을 때 방어 +1', bonus: 1 },
      cleric:    { name: '성직자',   text: '내 회복 +2', bonus: 2 },
      rogue:     { name: '도적',     text: '2까지 넘쳐도 포섭', over: 2 },
      archer:    { name: '궁수',     text: '불리한 상성에도 피해가 줄지 않음' },
      hunter:    { name: '사냥꾼',   text: '유리한 상성으로 치면 피해 +3', bonus: 3 },
      smith:     { name: '대장장이', text: '일반 카드 1장마다 피해 +2', bonus: 2 },
      bard:      { name: '음유시인', text: '내가 보태는 동료 카드: 숫자 +2, 효과는 두 번', bonus: 2, times: 2 },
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
      minion:  { fire: '불꽃 임프', water: '물 슬라임', wind: '바람 정령', earth: '고블린', electric: '번개 해골병사' },
      general: { fire: '화염 드래곤', water: '리자드맨 용사', wind: '질풍의 암흑기사', earth: '오크 대장', electric: '번개 리치' },
      boss:    { fire: '마왕 그믐', water: '마왕 그믐', wind: '마왕 그믐', earth: '마왕 그믐', electric: '마왕 그믐' },
    },
  };

  root.SE_CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
