/* 별빛 원정대 - 임시 그림 (모두 직접 그린 SVG, 5단계에서 교체 가능) */
(function (root) {
  const ICON = {
    fire: '<path d="M12 2c1 4 6 6.5 6 12a6 6 0 0 1-12 0c0-2.5 1.2-4 2.5-5.2.2 1.6.9 2.6 2 3C10 8.5 10 5 12 2z"/>',
    water: '<path d="M12 2.5S5 10.5 5 15a7 7 0 0 0 14 0c0-4.5-7-12.5-7-12.5z"/>',
    wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    earth: '<path d="M1.5 20L9 6.5l4 7 2.5-3.7L22.5 20z"/>',
    star: '<path d="M12 2.5l2.8 6.3 6.7.6-5.1 4.5 1.5 6.6L12 17l-5.9 3.5 1.5-6.6-5.1-4.5 6.7-.6z"/>',
  };
  const icon = (name, cls) => `<svg class="icon ${cls || ''}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICON[name]}</svg>`;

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
