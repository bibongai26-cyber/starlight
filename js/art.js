/* 별빛 원정대 - 그림 조각
 * 원본 그림은 icons.js (game-icons.net, CC BY 3.0) 에 있습니다. */
(function (root) {
  const ICONS = root.SE_ICONS;
  // 버튼에만 쓰는 단순한 선 그림
  const LINE = {
    menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
    undo: '<path d="M8.5 4L4 8.5 8.5 13M4.5 8.5H14a5.5 5.5 0 0 1 0 11H8"/>',
  };

  // 아이콘. 두 번째 값이 'no'면 빗금(안 통함)을 긋는다
  function icon(name, cls) {
    if (LINE[name]) return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LINE[name]}</svg>`;
    const slash = cls === 'no' ? '<path d="M70 70L442 442" stroke="#0c1417" stroke-width="110"/><path d="M70 70L442 442" stroke="#ff8a70" stroke-width="48" stroke-linecap="round"/>' : '';
    return `<svg class="icon" viewBox="0 0 512 512" fill="currentColor" aria-hidden="true">${ICONS[name]}${slash}</svg>`;
  }

  // 적: 속성 빛을 등진 검은 형체. 눈과 갈라진 틈으로 빛이 새어 나온다 (빛은 CSS의 --tone)
  function monster(tier, art) {
    const body = ICONS[tier === 'boss' ? 'boss' : `${tier}-${art}`];
    return `<svg class="monster" viewBox="-12 -12 536 536" aria-hidden="true">
      <defs><linearGradient id="hide" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26343a"/><stop offset=".55" stop-color="#121b1f"/><stop offset="1" stop-color="#080d0f"/></linearGradient></defs>
      <g fill="url(#hide)">${body}</g></svg>`;
  }

  // 능선에 선 원정대. 사람 수만큼 서고, 지금 차례인 사람이 밝다
  function party(count, turn) {
    let out = '';
    for (let i = 0; i < count; i++) out += `<span class="${i === turn ? 'now' : ''}">${icon(`party-${i + 1}`)}</span>`;
    return `<div class="party" aria-hidden="true">${out}</div>`;
  }

  root.SE_ART = { icon, monster, party };
})(globalThis);
