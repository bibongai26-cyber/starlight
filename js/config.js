/* 별빛 원정대 - 설정 파일
 * 밸런스를 바꿀 때는 이 파일의 숫자만 고치면 됩니다.
 * 고친 값은 "새 게임"부터 적용됩니다.
 */
(function (root) {
  const CONFIG = {
    version: '0.12.1',   // 올릴 때마다 바꾸고, index.html 의 ?v= 도 같게 (안 바꾸면 기기에 옛 파일이 남음)

    // 속성. beats: 이 속성이 이기는 속성 (물 > 불 > 바람 > 땅 > 전기 > 물)
    suits: {
      water:    { name: '물',   beats: 'fire' },
      fire:     { name: '불',   beats: 'wind' },
      wind:     { name: '바람', beats: 'earth' },
      earth:    { name: '땅',   beats: 'electric' },
      electric: { name: '전기', beats: 'water' },
    },
    affinity: { strong: 1.5, weak: 0.5 }, // 유리한 상성 / 불리한 상성 피해 배수. 카드마다 먼저 곱하고 그다음 모두 더한다 (합계의 소수점은 올림)

    // 추가 효과: 속성과 상관없이 특수 카드와 동료 효과 카드에 붙습니다. 카드 1장마다 한 번씩 일어납니다
    effects: {
      taunt:  { name: '도발', text: '이번 반격을 받을 사람 고르기', tip: '반격받을 사람 고르기' },
      weaken: { name: '약화', text: '이 적의 공격력 -3. 계속 남고, 겹친다', tip: '적 공격력 -3', amount: 3 },
      draw:   { name: '보급', text: '모두 카드 1장씩 뽑기', tip: '모두 1장씩 뽑기', amount: 1 },
      combo:  { name: '연격', text: '반격받기 전에 한 번 더 내기', tip: '반격 전에 한 번 더 내기' },
      heal:   { name: '회복', text: '버린 카드를 뽑기 더미로. 함께 낸 카드의 합계만큼', tip: '버린 카드를 뽑기 더미로' },
    },

    // 덱
    deck: {
      // 일반 카드: 속성마다 들어가는 숫자
      normal: [3, 5, 6, 7, 8, 10],
      // 특수 카드: 속성마다 들어가는 숫자와, 전체에서 효과별 장수 (합이 특수 카드 수와 같아야 함)
      // 어느 카드에 어떤 효과가 붙는지는 매판 무작위
      // 나오는 비율: 도발 ≥ 약화 = 보급 ≥ 연격 >> 회복. 아래 동료 카드까지 더해도 이 순서를 지킨다 (tests 가 확인)
      special: { values: [4, 6, 8, 9, 10], effects: { taunt: 8, weaken: 6, draw: 6, combo: 4, heal: 1 } },
      // 동료 카드: 다른 사람 차례에만. 일반(숫자: 장수, 속성은 골고루)과 효과(피해 없음, 효과: 장수)
      // 연격은 공격을 도울 때만 쓸 수 있고, 도발은 넣지 않습니다
      ally: { normal: { 1: 2, 2: 2, 3: 2 }, effects: { weaken: 2, draw: 2, combo: 2 } },
    },
    // 스킬 카드: 장수는 아래 players 에서 인원별로 정합니다. 쉼터에서는 이 중 무작위로 1장을 받습니다
    // 별빛은 혼자 내도 되고, 나머지는 다른 카드에 얹어야 합니다 (engine.js 의 SOLO)
    skills: {
      wild:      { name: '별빛', text: '공격할 때 내면 반격 없이 다음 차례로, 막을 때 내면 공격을 모두 막는다. 혼자 내도, 다른 카드와 함께 내도 된다', tip: '반격 없이 다음 차례로', guard: '공격을 모두 막고 다음 차례로' },
      rainbow:   { name: '무지개', text: '함께 낸 카드가 모두 유리한 상성이 된다', tip: '함께 낸 카드가 모두 유리(×1.5)' },
      boomerang: { name: '부메랑', text: '함께 낸 내 카드가 손으로 돌아온다', tip: '함께 낸 카드가 손으로 돌아오기' },
    },

    // 적의 다섯 단계. 세기는 지배자 > 타락자 > 초월자 > 침략자 > 방황자 라서 중간에 고비가 한 번 온다
    // value: 포섭했을 때 카드 값, foes: 그 단계에 나오는 적
    tiers: {
      wanderer:  { name: '방황자', value: 10, foes: ['slime', 'goblin', 'skeleton'] },
      invader:   { name: '침략자', value: 12, foes: ['lizard', 'orc', 'imp'] },
      fallen:    { name: '타락자', value: 16, foes: ['knight', 'lich', 'vampire'] },   // 중간보스
      ascendant: { name: '초월자', value: 14, foes: ['dragon', 'leviathan', 'archdemon'] },
      ruler:     { name: '지배자', value: 0,  foes: ['boss'] },
    },
    // 적과 속성. 적마다 어울리는 속성만 나오고, 속성에 따라 이름 앞의 말과 그림이 달라진다 (img/foes/적-속성.webp)
    foes: {
      slime:     { name: '슬라임',     suits: { water: '물결의', fire: '용암의', earth: '진흙의' } },
      goblin:    { name: '고블린',     suits: { earth: '바위굴의', wind: '돌풍의', fire: '횃불의' } },
      skeleton:  { name: '해골병사',   suits: { electric: '번개의', earth: '무덤의', water: '서리의' } },
      lizard:    { name: '리자드맨',   suits: { water: '파도의', wind: '질풍의', earth: '늪지의' } },
      orc:       { name: '오크',       suits: { earth: '대지의', fire: '화염의', electric: '천둥의' } },
      imp:       { name: '임프',       suits: { fire: '불꽃의', electric: '섬광의', wind: '회오리의' } },
      knight:    { name: '암흑기사',   suits: { wind: '칼바람의', fire: '업화의', electric: '뇌전의' } },
      lich:      { name: '리치',       suits: { electric: '낙뢰의', water: '빙하의', earth: '묘지의' } },
      vampire:   { name: '뱀파이어',   suits: { water: '안개의', wind: '밤바람의', fire: '핏빛 불꽃의' } },
      dragon:    { name: '드래곤',     suits: { fire: '홍염의', wind: '폭풍의', electric: '벼락의' } },
      leviathan: { name: '레비아탄',   suits: { water: '심해의', electric: '뇌우의', wind: '태풍의' } },
      archdemon: { name: '아크데몬',   suits: { fire: '지옥불의', earth: '나락의', electric: '흑뢰의' } },
      boss:      { name: '마왕 그믐',  suits: null }, // 속성은 다섯 가지 중 무작위
    },

    // 원정 길: 적의 수는 판마다 5~10명 중 무작위 (쉼터는 빼고 센 수). rest 는 쉼터
    paths: {
      5:  ['wanderer', 'invader', 'invader', 'ascendant', 'ruler'],
      6:  ['wanderer', 'wanderer', 'invader', 'invader', 'ascendant', 'ruler'],
      7:  ['wanderer', 'invader', 'invader', 'fallen', 'rest', 'ascendant', 'ascendant', 'ruler'],
      8:  ['wanderer', 'wanderer', 'invader', 'invader', 'fallen', 'rest', 'ascendant', 'ascendant', 'ruler'],
      9:  ['wanderer', 'wanderer', 'invader', 'fallen', 'rest', 'ascendant', 'ascendant', 'fallen', 'rest', 'ascendant', 'ruler'],
      10: ['wanderer', 'wanderer', 'invader', 'invader', 'fallen', 'rest', 'ascendant', 'ascendant', 'fallen', 'rest', 'ascendant', 'ruler'],
    },
    // 쉼터: 각자 하나씩 고르기. 손패 가득 채우기 / 무작위 스킬 카드 1장 / 부활 토큰 token개 (둘이 골라야 1개)
    rest: { token: 0.5 },

    // 인원별 손패 수, 스킬 카드 장수, 단계별 체력과 공격력. tests/simulate.js 로 승률 70% 안팎에 맞춘 값
    // 어려우면 ruler(지배자)와 fallen(중간보스)의 atk 를 1~2씩 낮추세요.
    players: {
      3: { hand: 7, skills: { wild: 2, rainbow: 1, boomerang: 1 }, hp: { wanderer: 8, invader: 14, fallen: 28, ascendant: 20, ruler: 42 }, atk: { wanderer: 3, invader: 7, fallen: 19, ascendant: 13, ruler: 24 } },
      4: { hand: 6, skills: { wild: 2, rainbow: 1, boomerang: 1 }, hp: { wanderer: 8, invader: 14, fallen: 31, ascendant: 20, ruler: 46 }, atk: { wanderer: 3, invader: 7, fallen: 21, ascendant: 14, ruler: 26 } },
      5: { hand: 6, skills: { wild: 2, rainbow: 2, boomerang: 2 }, hp: { wanderer: 8, invader: 15, fallen: 35, ascendant: 22, ruler: 54 }, atk: { wanderer: 3, invader: 8, fallen: 25, ascendant: 16, ruler: 31 } },
    },
    // 길이(적의 수)에 따라 위의 값에 곱하는 배수. 쉼터가 있는 긴 원정은 그만큼 적도 세다
    scale: {
      5: { hp: 1.02, atk: 1.13 }, 6: { hp: 1, atk: 1.03 }, 7: { hp: 1.08, atk: 1.2 }, 8: { hp: 1.07, atk: 1.18 }, 9: { hp: 1.08, atk: 1.27 }, 10: { hp: 1.06, atk: 1.24 },
    },
    defaultPlayers: 4,
    reviveTokens: 1,      // 부활 토큰 수 (팀 전체 공용)
    reviveDraw: 1,        // 누가 부활하면 다른 사람들이 뽑는 장수 (손패가 가득 찬 사람은 빼고)

    // 합체: 한 판에 쓸 수 있는 횟수 (공격과 방어를 합쳐서). 모두 속성 카드 1장씩 동시에 낸다
    teamTokens: 2,
    teamShare: 0.5,       // 합체에서 동료들의 피해와 방어 배수 (차례인 사람은 1배)

    // 장난꾸러기: 한 판에 count명의 적(첫 적과 지배자 빼고)에게 무작위로 붙고, 그 적을 물리치면 끝난다
    // 말 규칙은 사람이 지키는 것. 어겨도 벌칙은 없고 웃고 넘어간다
    pranks: {
      count: 2,
      list: {
        witch: { name: '침묵의 마녀',        text: '말 금지! 몸짓으로만' },
        clown: { name: '거꾸로 광대',        text: '뭐든지 반대로 말하기!' },
        thief: { name: '간식 도둑 고블린',   text: '차례마다 누군가의 카드 1장을 훔친다!' },
      },
    },

    // 직업: 시작할 때 겹치지 않게 무작위로 받습니다. active 는 직접 쓰는 능력 (적마다 1회)
    jobs: {
      knight:    { name: '기사',     text: '내가 막을 때 방어 +2', bonus: 2 },
      guardian:  { name: '수호자',   text: '동료가 막을 때 방어 +1', bonus: 1 },
      cleric:    { name: '성직자',   text: '누가 부활하면 동료들이 2장씩 뽑기', draw: 2 },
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
    secondsPerTurn: 50,   // 예상 시간 계산용 (한 차례에 걸리는 시간)
  };

  root.SE_CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
