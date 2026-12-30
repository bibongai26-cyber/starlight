/* 별빛 원정대 - 임시 그림 (모두 직접 그린 SVG, 5단계에서 교체 가능) */
(function (root) {
  const ICON = {
    fire: '<path d="M12 2c1 4 6 6.5 6 12a6 6 0 0 1-12 0c0-2.5 1.2-4 2.5-5.2.2 1.6.9 2.6 2 3C10 8.5 10 5 12 2z"/>',
    water: '<path d="M12 2.5S5 10.5 5 15a7 7 0 0 0 14 0c0-4.5-7-12.5-7-12.5z"/>',
    wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    earth: '<path d="M1.5 20L9 6.5l4 7 2.5-3.7L22.5 20z"/>',
    star: '<path d="M12 2.5l2.8 6.3 6.7.6-5.1 4.5 1.5 6.6L12 17l-5.9 3.5 1.5-6.6-5.1-4.5 6.7-.6z"/>',
    // 상태
    heart: '<path d="M12 21S3 14.5 3 8.5A4.7 4.7 0 0 1 12 6.5a4.7 4.7 0 0 1 9 2C21 14.5 12 21 12 21z"/>',
    sword: '<path d="M21.5 2.5l-.8 5L11 17l-4-4 9.5-9.7zM4.5 12.5l7 7-1.7 1.7-2.5-2.5L4.5 21.5l-2-2 2.8-2.8-2.5-2.5z"/>',
    claw: '<path d="M6 3c1.5 6 .5 12-3 17M13 3c1.5 6 .5 12-3 18M20 3c1.5 6 .5 12-3 17" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
    shield: '<path d="M12 2l8.5 3v6c0 5.5-3.6 9-8.5 11-4.9-2-8.5-5.5-8.5-11V5z"/>',
    deck: '<path d="M4 7.5V19a2.5 2.5 0 0 0 2.5 2.5H15V19H8.5A2 2 0 0 1 6.5 17V7.5z"/><rect x="8.5" y="2.5" width="12" height="15" rx="2.2"/>',
    discard: '<rect x="4.5" y="3" width="13" height="17" rx="2.3" fill="none" stroke="currentColor" stroke-width="2.2" transform="rotate(12 11 12)"/>',
    heal: '<path d="M20 10.5A8.3 8.3 0 0 0 5 7.5L3.5 9.5M3.5 4v5.5H9M4 13.5a8.3 8.3 0 0 0 15 3l1.5-2M20.5 20v-5.5H15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    draw: '<rect x="2.5" y="3" width="11" height="18" rx="2.3"/><path d="M19 8.5v7M15.5 12h7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    undo: '<path d="M8.5 4L4 8.5 8.5 13M4.5 8.5H14a5.5 5.5 0 0 1 0 11H8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    // 직업
    knight: '<path d="M12 2l8.5 3v6c0 5.5-3.6 9-8.5 11-4.9-2-8.5-5.5-8.5-11V5z"/>',
    cleric: '<path d="M12 21S3 14.5 3 8.5A4.7 4.7 0 0 1 12 6.5a4.7 4.7 0 0 1 9 2C21 14.5 12 21 12 21z"/>',
    rogue: '<path fill-rule="evenodd" d="M1.5 7.5c5-2.3 16-2.3 21 0 0 6.5-2.7 9.5-6 9.5-2.5 0-3-2-4.5-2s-2 2-4.5 2c-3.3 0-6-3-6-9.5zM5 11.5c1 2 3.5 2.2 5 .5-1.5-1.7-3.7-1.7-5-.5zm14 0c-1.3-1.2-3.5-1.2-5 .5 1.5 1.7 4 1.5 5-.5z"/>',
    mage: '<path d="M13 1.5l4.5 13.3c2.7.5 5 1.4 5 2.7 0 2-5 3.5-10.5 3.5S1.5 19.5 1.5 17.5c0-1.3 2.3-2.2 5-2.7L9 6.5z"/>',
    commander: '<path d="M4.5 2v20H7v-7.5h13.5L17 9l3.5-5.5H7V2z"/>',
    scout: '<path fill-rule="evenodd" d="M12 4.5C6.5 4.5 2.8 8.8 1.3 12c1.5 3.2 5.2 7.5 10.7 7.5s9.2-4.3 10.7-7.5C21.2 8.8 17.5 4.5 12 4.5zm0 3.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/>',
  };
  // 아이콘. 두 번째 값이 'no'면 빗금(안 통함)을 긋는다
  const icon = (name, cls) => `<svg class="icon ${cls || ''}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICON[name]}${cls === 'no' ? '<path d="M3 3l18 18" stroke="#232549" stroke-width="6"/><path d="M3 3l18 18" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>' : ''}</svg>`;

  const TONE = {
    fire: ['#e8613a', '#b93a1b', '#ffd08a'],
    water: ['#4a93ea', '#2160b4', '#c9e6ff'],
    wind: ['#37b59f', '#14806f', '#cdf5e6'],
    earth: ['#b58348', '#7c5122', '#f1d7ab'],
  };
  // 속성마다 다른 몸통
  const BODY = {
    fire: 'M100 14c8 30 58 48 58 104 0 36-26 62-58 62s-58-26-58-62c0-24 12-36 22-50 4 14 10 20 18 22-2-28 4-56 18-76z',
    water: 'M100 18c0 0-60 62-60 104 0 34 27 58 60 58s60-24 60-58c0-42-60-104-60-104z',
    wind: 'M52 180c-20 0-34-14-34-32 0-17 12-29 28-31-4-32 18-57 48-57 26 0 45 16 50 40 24-2 40 16 40 38 0 24-16 42-40 42z',
    earth: 'M40 180l-18-46 18-54 40-34 46 6 38 38 14 52-16 38z',
  };
  const EYE_Y = { fire: 122, water: 124, wind: 122, earth: 112 };

  function face(y, tone, angry) {
    const brow = angry
      ? `<path d="M62 ${y - 22}l26 12M138 ${y - 22}l-26 12" stroke="${tone[1]}" stroke-width="8" stroke-linecap="round"/>` : '';
    const mouth = angry
      ? `<path d="M80 ${y + 28}h40l-6 12-7-8-7 8-7-8-7 8z" fill="#2a2147"/>`
      : `<path d="M88 ${y + 25}q12 11 24 0" fill="none" stroke="#2a2147" stroke-width="5" stroke-linecap="round"/>`;
    return `<circle cx="78" cy="${y}" r="13" fill="#fff"/><circle cx="122" cy="${y}" r="13" fill="#fff"/>
      <circle cx="81" cy="${y + 2}" r="6" fill="#2a2147"/><circle cx="119" cy="${y + 2}" r="6" fill="#2a2147"/>${brow}${mouth}`;
  }

  function monster(tier, suit) {
    const t = TONE[suit];
    let inner;
    if (tier === 'boss') {
      // 그믐: 별을 삼킨 달 마왕. 배 속에 별이 비친다.
      const star = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#ffc94a">${ICON.star}</g>`;
      inner = `<path d="M46 62L30 12l40 26zM154 62l16-50-40 26z" fill="${t[1]}"/>
        <circle cx="100" cy="108" r="78" fill="${t[0]}"/><circle cx="108" cy="102" r="70" fill="#2b2352"/>
        <circle cx="80" cy="86" r="13" fill="#fff"/><circle cx="130" cy="86" r="13" fill="#fff"/>
        <circle cx="84" cy="88" r="6" fill="#2a2147"/><circle cx="126" cy="88" r="6" fill="#2a2147"/>
        <path d="M62 64l28 12M148 64l-28 12" stroke="${t[2]}" stroke-width="7" stroke-linecap="round"/>
        <path d="M76 112q28 18 58 0l-6 14-9-7-9 9-9-9-9 8-9-9z" fill="${t[2]}"/>
        ${star(66, 134, 1)}${star(96, 142, 1.3)}${star(130, 130, .9)}`;
    } else {
      const general = tier === 'general';
      const y = EYE_Y[suit];
      const horns = general
        ? `<path d="M50 88C22 80 14 54 22 34c10 18 24 26 44 30zM150 88c28-8 36-34 28-54-10 18-24 26-44 30z" fill="${t[2]}"/>` : '';
      inner = `${horns}<path d="${BODY[suit]}" fill="${t[0]}"/>
        <path d="${BODY[suit]}" fill="${t[1]}" opacity=".35" clip-path="inset(76% 0 0 0)"/>${face(y, t, general)}`;
    }
    return `<svg class="monster monster-${tier}" viewBox="0 0 200 190" color="${t[2]}" aria-hidden="true">${inner}</svg>`;
  }

  root.SE_ART = { icon, monster };
})(globalThis);
