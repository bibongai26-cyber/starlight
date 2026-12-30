/* 별빛 원정대 - 그림 조각
 * 아이콘 원본은 icons.js (game-icons.net, CC BY 3.0),
 * 적 그림은 img/foes 에 있고, 이 프로젝트에서 직접 그렸습니다 (tools/foes/foes.py). */
(function (root) {
  const ICONS = root.SE_ICONS;
  // 버튼에만 쓰는 단순한 선 그림
  const LINE = {
    menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    unfull: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
    sound: '<path d="M4 9.5v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>',
    mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
    undo: '<path d="M8.5 4L4 8.5 8.5 13M4.5 8.5H14a5.5 5.5 0 0 1 0 11H8"/>',
  };

  function icon(name) {
    if (LINE[name]) return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LINE[name]}</svg>`;
    return `<svg class="icon" viewBox="0 0 512 512" fill="currentColor" aria-hidden="true">${ICONS[name]}</svg>`;
  }

  // 적의 전신 그림: img/foes/{적}-{속성}.webp. FLYING 은 땅에서 떠 있는 적
  const FLYING = ['imp', 'lich'];
  const foeFlies = (foe) => FLYING.includes(foe);
  const foeSrc = (art) => `img/foes/${art}.webp?v=${root.SE_CONFIG.version}`;
  const loaded = new Map(); // 다시 그릴 때 깜빡이지 않게 같은 그림을 재사용
  function picture(src, cls) {
    if (!loaded.has(src)) {
      const img = new Image();
      img.className = cls; img.alt = ''; img.decoding = 'sync'; img.draggable = false;
      img.src = src;
      loaded.set(src, img);
    }
    return loaded.get(src);
  }
  const foe = (art) => picture(foeSrc(art), 'monster');
  const camp = () => picture(`img/camp.webp?v=${root.SE_CONFIG.version}`, 'monster camp');
  /** 이번 판에 나올 그림만 미리 받아 둔다 (나타나는 장면이 끊기지 않게) */
  function preload(enemies) {
    for (const img of [...enemies.map((e) => foe(e.art)), ...(enemies.some((e) => e.rest) ? [camp()] : [])]) if (!img.complete) img.decode().catch(() => {});
  }
  const thumb = (art) => `<img class="thumb" alt="" draggable="false" src="${foeSrc(art)}">`;
  /** 부활 토큰 수. 반 개는 ½ */
  const tokens = (n) => `${Math.floor(n) || (n % 1 ? '' : 0)}${n % 1 ? '½' : ''}`;

  // 능선에 선 원정대. 사람 수만큼 서고, 지금 차례인 사람이 밝다
  function party(count, turn, down) {
    let out = '';
    const left = Math.ceil(count / 2); // 적을 가리지 않게 왼쪽과 오른쪽에 나눠 선다
    for (let i = 0; i < count; i++) out += `${i === left ? '<i></i>' : ''}<span class="${i === turn ? 'now' : ''}${down && i === turn ? ' down' : ''}${i >= left ? ' right' : ''}">${icon(`party-${i + 1}`)}</span>`;
    return `<div class="party" aria-hidden="true">${out}</div>`;
  }

  root.SE_ART = { icon, foe, camp, preload, foeFlies, thumb, tokens, party };
})(globalThis);
