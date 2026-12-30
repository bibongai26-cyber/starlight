/* 별빛 원정대 - 그림 조각
 * 아이콘 원본은 icons.js (game-icons.net, CC BY 3.0),
 * 적 그림은 img/foes (The Battle for Wesnoth, CC BY-SA 4.0) 에 있습니다. */
(function (root) {
  const ICONS = root.SE_ICONS;
  // 버튼에만 쓰는 단순한 선 그림
  const LINE = {
    menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
    undo: '<path d="M8.5 4L4 8.5 8.5 13M4.5 8.5H14a5.5 5.5 0 0 1 0 11H8"/>',
  };

  function icon(name) {
    if (LINE[name]) return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LINE[name]}</svg>`;
    return `<svg class="icon" viewBox="0 0 512 512" fill="currentColor" aria-hidden="true">${ICONS[name]}</svg>`;
  }

  // 적의 전신 그림. 한 파일 버전에서는 SE_FOES 에 그림이 들어 있다
  const FLYING = ['minion-wind', 'minion-electric', 'general-fire', 'general-wind'];
  const foeName = (tier, art) => (tier === 'boss' ? 'boss' : `${tier}-${art}`);
  const foeSrc = (name) => (root.SE_FOES && root.SE_FOES[name]) || `img/foes/${name}.webp`;
  const foeFlies = (tier, art) => FLYING.includes(foeName(tier, art));
  const loaded = new Map(); // 다시 그릴 때 깜빡이지 않게 같은 그림을 재사용
  function foe(tier, art) {
    const name = foeName(tier, art);
    if (!loaded.has(name)) {
      const img = new Image();
      img.className = 'monster'; img.alt = ''; img.decoding = 'sync'; img.draggable = false;
      img.src = foeSrc(name);
      loaded.set(name, img);
    }
    return loaded.get(name);
  }
  const thumb = (tier, art) => `<img class="thumb" alt="" draggable="false" src="${foeSrc(foeName(tier, art))}">`;

  // 능선에 선 원정대. 사람 수만큼 서고, 지금 차례인 사람이 밝다
  function party(count, turn) {
    let out = '';
    for (let i = 0; i < count; i++) out += `<span class="${i === turn ? 'now' : ''}">${icon(`party-${i + 1}`)}</span>`;
    return `<div class="party" aria-hidden="true">${out}</div>`;
  }

  root.SE_ART = { icon, foe, foeFlies, thumb, party };
})(globalThis);
