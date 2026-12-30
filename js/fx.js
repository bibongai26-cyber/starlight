/* 별빛 원정대 - 화면 효과: 불꽃, 물보라, 번개, 폭죽 같은 입자를 캔버스에 그린다
 * 좌표는 모두 화면(viewport) 기준. 크기는 u(화면 높이의 1%)에 맞춘다.
 * 입자가 하나도 없으면 멈춰 있고, 기기가 느리면 스스로 입자를 줄인다. */
(function (root) {
  const calm = root.matchMedia('(prefers-reduced-motion: reduce)').matches; // 움직임을 줄여 달라는 기기 설정
  const COLOR = {
    fire: ['#fff3b0', '#ffb02e', '#ff6a1f', '#d42a10'], water: ['#e8fbff', '#8fdcff', '#37a2ff', '#1c5fc4'], wind: ['#eafff7', '#9df5da', '#45d9b4', '#1f8f78'],
    earth: ['#dcb27a', '#b87c3c', '#8f5f2c', '#5b3b1b'], electric: ['#ffffff', '#fff6a8', '#ffe14a', '#c9a0ff'],
    gold: ['#fffbe0', '#ffe38a', '#e9b13f', '#b0741a'], star: ['#ffffff', '#dff3ff', '#a9d4ff', '#c8b8ff'], heal: ['#f4ffe4', '#c4f58c', '#7ddb58', '#3f9d45'],
    steel: ['#ffffff', '#dfe9ee', '#a9bcc6', '#6d828d'], red: ['#ffd9cc', '#ff7a55', '#d92f1c', '#7f1210'], dark: ['#b79cff', '#7c4dff', '#4a1f9e', '#1b0b38'], dust: ['#a8b3b0', '#7f8d8b', '#5b6a6a', '#3f4c4e'],
  };
  const PARTY = ['#ff5a4d', '#ffd23f', '#3ddc97', '#4aa8ff', '#c77dff', '#ff9f45'];
  const rand = (a, b) => a + Math.random() * (b - a);
  const any = (list) => list[Math.floor(Math.random() * list.length)];
  const TAU = Math.PI * 2;

  let cv = null; let g = null; let u = 8; let dpr = 1; let raf = 0; let prev = 0;
  let q = 1; let slow = 0; let smooth = 0; // 입자 양 (느린 기기에서 줄어든다)
  let list = [];
  let mood = null;              // 적 둘레에 늘 떠다니는 입자 { suit, box, rate }
  let due = 0;
  let busy = false;             // 장면이 펼쳐지는 중 (입자가 많다)

  function open() {
    if (cv) return;
    cv = document.createElement('canvas'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true');
    document.body.append(cv);
    g = cv.getContext('2d');
    size(); root.addEventListener('resize', size);
  }
  function size() {
    dpr = Math.min(1.5, root.devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    u = innerHeight / 100;
  }

  // 부드러운 빛 덩어리 그림은 색마다 한 번만 만든다
  const sprites = {};
  function glow(color) {
    if (sprites[color]) return sprites[color];
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const x = c.getContext('2d'); const r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, color); r.addColorStop(0.25, `${color}cc`); r.addColorStop(1, `${color}00`);
    x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    sprites[color] = c;
    return c;
  }

  // ---------- 입자 ----------
  function add(p) {
    if (calm || document.hidden) return;
    open();
    if (list.length > 1600) return;
    list.push({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, life: 0.8, t: 0, size: u, rot: 0, vr: 0, alpha: 1, ...p });
    if (!raf) { prev = performance.now(); raf = requestAnimationFrame(tick); }
  }
  const later = (delay, f) => setTimeout(f, delay);
  const many = (n, f) => { for (let i = 0, m = Math.max(1, Math.round(n * q)); i < m; i++) f(i, m); };

  const DRAW = {
    glow(p, k) { const s = p.size * (p.grow ? 1 + p.grow * k : 1 - k * 0.6) * 2; g.globalAlpha = p.alpha * (1 - k) ** 1.2; g.drawImage(glow(p.color), p.x - s / 2, p.y - s / 2, s, s); },
    smoke(p, k) { const s = p.size * (1 + (p.grow || 1.6) * k) * 2; g.globalAlpha = p.alpha * Math.sin(Math.PI * Math.min(1, k * 0.9 + 0.1)) * 0.5; g.drawImage(glow(p.color), p.x - s / 2, p.y - s / 2, s, s); },
    streak(p, k) { const l = 0.035 * (p.long || 1); g.globalAlpha = p.alpha * (1 - k); g.strokeStyle = p.color; g.lineWidth = p.size * (1 - k * 0.7); g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * l, p.y - p.vy * l); g.stroke(); },
    shard(p, k) { g.globalAlpha = Math.min(1, (1 - k) * 2.5) * p.alpha; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.color; g.strokeStyle = '#0009'; g.lineWidth = p.size * 0.12; const s = p.size; g.beginPath(); g.moveTo(-s, -s * 0.4); g.lineTo(-s * 0.1, -s); g.lineTo(s, -s * 0.2); g.lineTo(s * 0.5, s * 0.8); g.lineTo(-s * 0.7, s * 0.6); g.closePath(); g.fill(); g.stroke(); g.restore(); },
    leaf(p, k) { g.globalAlpha = Math.min(1, (1 - k) * 2) * p.alpha; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, 0.35 + 0.3 * Math.sin(p.t * 9 + p.rot)); g.fillStyle = p.color; g.beginPath(); g.moveTo(-p.size, 0); g.quadraticCurveTo(0, -p.size, p.size, 0); g.quadraticCurveTo(0, p.size, -p.size, 0); g.fill(); g.restore(); },
    drop(p, k) { g.globalAlpha = Math.min(1, (1 - k) * 2.2) * p.alpha; const a = Math.atan2(p.vy, p.vx); const s = p.size * (1 - k * 0.4); g.save(); g.translate(p.x, p.y); g.rotate(a); g.fillStyle = p.color; g.beginPath(); g.ellipse(0, 0, s * 1.5, s * 0.8, 0, 0, TAU); g.fill(); g.fillStyle = '#ffffffb0'; g.beginPath(); g.arc(s * 0.5, -s * 0.2, s * 0.28, 0, TAU); g.fill(); g.restore(); },
    star(p, k) { const s = p.size * Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.15)) * (0.75 + 0.25 * Math.sin(p.t * 22 + p.rot)); g.globalAlpha = p.alpha * (1 - k * k); g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.color; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.2 : s; g.lineTo(r * Math.cos((i * Math.PI) / 4), r * Math.sin((i * Math.PI) / 4)); } g.closePath(); g.fill(); g.restore(); const h = s * 2.4; g.globalAlpha *= 0.5; g.drawImage(glow(p.color), p.x - h / 2, p.y - h / 2, h, h); },
    paper(p, k) { g.globalAlpha = Math.min(1, (1 - k) * 4) * p.alpha; g.save(); g.translate(p.x + Math.sin(p.t * 3 + p.rot) * u, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.t * 8 + p.rot)); g.fillStyle = p.color; g.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size); g.restore(); },
    ring(p, k) { const e = 1 - (1 - k) ** 3; g.globalAlpha = p.alpha * (1 - k); g.strokeStyle = p.color; g.lineWidth = Math.max(0.5, p.wide * (1 - k)); g.beginPath(); g.ellipse(p.x, p.y, p.size * e, p.size * e * (p.flat || 1), p.rot, 0, TAU); g.stroke(); },
    // 번개: 꺾인 선을 굵은 색 위에 흰 심지로
    bolt(p, k) { if (Math.random() < 0.18 && k > 0.2) return; g.globalAlpha = p.alpha * (1 - k) ** 0.7; g.lineJoin = 'round'; for (const [w, c] of [[2.6, p.color], [1, '#ffffff']]) { g.strokeStyle = c; g.lineWidth = p.size * w * (1 - k * 0.5); g.beginPath(); for (const line of p.lines) line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } },
    // 초승달 모양 칼바람
    slash(p, k) { const e = Math.min(1, k * 2.4); g.globalAlpha = p.alpha * (k < 0.4 ? 1 : (1 - k) / 0.6); g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.color; const l = p.size; const w = p.size * 0.17 * (1 - k * 0.7); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l + 2 * l * e * 0.5, -w * 2.6, -l + 2 * l * e, 0); g.quadraticCurveTo(-l + 2 * l * e * 0.5, -w * 0.7, -l, 0); g.fill(); g.restore(); },
    // 땅에서 솟는 빛기둥
    beam(p, k) { const w = p.size * Math.sin(Math.PI * Math.min(1, k + 0.08)); const h = p.tall; const f = g.createLinearGradient(p.x - w, 0, p.x + w, 0); f.addColorStop(0, `${p.color}00`); f.addColorStop(0.5, p.color); f.addColorStop(1, `${p.color}00`); g.globalAlpha = p.alpha * (1 - k * k); g.fillStyle = f; g.fillRect(p.x - w, p.y - h, w * 2, h); },
    // 화면 전체의 번쩍임과 어둠. peak: 가장 진한 때(0~1)
    veil(p, k) { g.globalAlpha = p.alpha * (k < p.peak ? k / p.peak : 1 - (k - p.peak) / (1 - p.peak)); g.fillStyle = p.color; g.fillRect(p.box.left, p.box.top, p.box.width, p.box.height); },
    // 빛살: 한 점에서 퍼지는 햇살
    rays(p, k) { g.save(); g.translate(p.x, p.y); g.rotate(p.rot + p.t * 0.5); g.globalAlpha = p.alpha * Math.sin(Math.PI * k); const f = g.createRadialGradient(0, 0, 0, 0, 0, p.size); f.addColorStop(0, p.color); f.addColorStop(1, `${p.color}00`); g.fillStyle = f; g.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.moveTo(0, 0); g.lineTo(p.size * Math.cos(a - 0.1), p.size * Math.sin(a - 0.1)); g.lineTo(p.size * Math.cos(a + 0.1), p.size * Math.sin(a + 0.1)); } g.fill(); g.restore(); },
  };
  const SOLID = ['smoke', 'shard', 'leaf', 'drop', 'paper', 'veil']; // 나머지는 빛이라 더해서 밝게 그린다

  function tick(now) {
    if (mood && !busy && now - prev < 30) { raf = requestAnimationFrame(tick); return; } // 잔잔할 때는 초당 30장이면 충분하다
    const real = (now - prev) / 1000; prev = now;
    const dt = Math.min(0.05, real);
    // 계속 느리면(초당 35장 아래) 입자를 줄인다
    slow = slow * 0.95 + (busy && real > 0.028 ? 0.05 : 0);
    if (slow > 0.6 && q > 0.35) { q *= 0.75; slow = 0; smooth = 0; }
    smooth = real < 0.02 ? smooth + real : 0;
    if (smooth > 3 && q < 1) { q = Math.min(1, q * 1.2); smooth = 0; } // 다시 매끄러워지면 천천히 되돌린다
    if (mood) { due += dt * mood.rate * q; while (due > 1) { due--; float(); } }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, innerWidth, innerHeight);
    const alive = [];
    for (const p of list) {
      p.t += dt;
      if (p.t >= p.life) continue;
      if (p.t < 0) { alive.push(p); continue; }
      p.vy += p.g * dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d;
      if (p.swirl) { const [cx, cy, w] = p.swirl; const dx = p.x - cx; const dy = p.y - cy; p.vx += -dy * w * dt - dx * w * 0.8 * dt; p.vy += dx * w * dt - dy * w * 0.8 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.floor && p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.6; p.vr *= 0.5; }
      alive.push(p);
    }
    list = alive;
    busy = list.length > 60;
    for (const light of [false, true]) {
      g.globalCompositeOperation = light ? 'lighter' : 'source-over';
      for (const p of list) if (p.t >= 0 && SOLID.includes(p.type) !== light) DRAW[p.type](p, p.t / p.life);
    }
    g.globalAlpha = 1;
    if (list.length || mood) raf = requestAnimationFrame(tick);
    else { raf = 0; g.clearRect(0, 0, innerWidth, innerHeight); }
  }

  // ---------- 조각 효과 ----------
  /** 사방으로 튀는 입자. o: { n, speed, size, life, type, up, spread(퍼지는 각), dir(방향), g, drag } */
  function burst(x, y, colors, o) {
    const c = COLOR[colors] || colors; const s = o || {};
    many(s.n || 20, () => {
      const a = (s.dir === undefined ? 0 : s.dir) + rand(-1, 1) * (s.spread === undefined ? Math.PI : s.spread); const v = rand(0.25, 1) * (s.speed || 60) * u;
      add({ type: s.type || 'glow', x: x + rand(-1, 1) * (s.from || 0) * u, y: y + rand(-1, 1) * (s.from || 0) * u, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (s.up || 0) * u, g: (s.g || 0) * u, drag: s.drag === undefined ? 2 : s.drag,
        life: rand(0.55, 1) * (s.life || 0.8), t: -(s.wait || 0) * Math.random(), size: rand(0.5, 1) * (s.size || 1.6) * u, rot: rand(0, TAU), vr: rand(-9, 9), color: any(c), grow: s.grow, long: s.long, floor: s.floor, alpha: s.alpha || 1 });
    });
  }
  const ring = (x, y, color, size, o) => add({ type: 'ring', x, y, color: (COLOR[color] || [0, color])[1], size: size * u, wide: 1.6 * u, life: 0.55, ...o });
  const veil = (box, color, alpha, life, peak) => add({ type: 'veil', box, color, alpha, life, peak: peak || 0.1 });
  const rays = (x, y, color, size, life) => add({ type: 'rays', x, y, color: COLOR[color][1], size: size * u, life: life || 1.4, alpha: 0.4, rot: rand(0, TAU) });
  const beam = (x, y, color, size, life) => add({ type: 'beam', x, y, color: COLOR[color][1], size: size * u, tall: y, life: life || 0.9, alpha: 0.8 });
  const twinkle = (x, y, color, n, spread, o) => many(n, () => add({ type: 'star', x: x + rand(-1, 1) * spread * u, y: y + rand(-1, 1) * spread * u, vy: -rand(2, 9) * u, life: rand(0.5, 1.2), t: -rand(0, 0.5), size: rand(0.7, 2.2) * u, color: any(COLOR[color]), rot: rand(0, 1), ...o }));

  function boltLine(x1, y1, x2, y2, rough) {
    const pts = [[x1, y1]]; const n = 9; const dx = x2 - x1; const dy = y2 - y1; const len = Math.hypot(dx, dy) || 1;
    for (let i = 1; i < n; i++) { const o = rand(-1, 1) * rough * len * 0.11; pts.push([x1 + (dx * i) / n - (dy / len) * o, y1 + (dy * i) / n + (dx / len) * o]); }
    pts.push([x2, y2]);
    return pts;
  }
  function bolt(x1, y1, x2, y2, o) {
    const main = boltLine(x1, y1, x2, y2, 1); const lines = [main];
    for (let i = 2; i < 8; i += 2) { const [x, y] = main[i]; const l = Math.hypot(x2 - x1, y2 - y1) * 0.22; const a = Math.atan2(y2 - y1, x2 - x1) + rand(-1, 1); lines.push(boltLine(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 1.4)); }
    add({ type: 'bolt', lines, color: COLOR.electric[2], size: 0.45 * u, life: 0.3, ...o });
  }

  // ---------- 속성별 공격 ----------
  /** 날아가는 동안 꼬리를 남긴다 */
  function trail(suit, x, y) {
    const c = COLOR[suit] || COLOR.gold;
    if (suit === 'fire') { burst(x, y, 'fire', { n: 3, speed: 12, size: 3, life: 0.4, up: 10 }); burst(x, y, 'dust', { n: 1, speed: 6, size: 2.4, life: 0.5, type: 'smoke', alpha: 0.5 }); } else if (suit === 'water') burst(x, y, 'water', { n: 3, speed: 16, size: 1, life: 0.45, type: 'drop', g: 60 });
    else if (suit === 'wind') { burst(x, y, 'wind', { n: 2, speed: 18, size: 1.4, life: 0.45, type: 'leaf' }); burst(x, y, 'wind', { n: 1, speed: 10, size: 2.4, life: 0.3 }); } else if (suit === 'earth') { burst(x, y, 'earth', { n: 2, speed: 14, size: 1, life: 0.5, type: 'shard', g: 90 }); burst(x, y, 'earth', { n: 1, speed: 6, size: 2.4, life: 0.45, type: 'smoke' }); } else if (suit === 'electric') { burst(x, y, 'electric', { n: 3, speed: 40, size: 0.4, life: 0.25, type: 'streak' }); if (Math.random() < 0.4) bolt(x, y, x + rand(-9, 9) * u, y + rand(-9, 9) * u, { life: 0.14, size: 0.25 * u }); } else burst(x, y, c, { n: 3, speed: 9, size: 1.6, life: 0.5, type: 'star' });
  }

  /** 적에게 맞는 순간. p 는 세기(1 이 보통), box 는 적 그림의 자리 */
  const HIT = {
    fire(x, y, p) {
      add({ type: 'glow', x, y, color: '#fff3b0', size: 13 * u * p, life: 0.28, grow: 0.8 });
      burst(x, y, 'fire', { n: 46 * p, speed: 62 * p, size: 4.6 * p, life: 0.75, up: 16, drag: 3 });
      burst(x, y, 'fire', { n: 34 * p, speed: 95 * p, size: 0.55, life: 0.9, type: 'streak', g: 60, drag: 1.4 });
      burst(x, y, ['#3a2a26', '#52403a', '#2a2020'], { n: 12 * p, speed: 26, size: 5, life: 1.3, type: 'smoke', up: 16, drag: 1.6, wait: 0.15 });
      burst(x, y + 6 * u, 'fire', { n: 18 * p, speed: 14, size: 1, life: 1.6, up: 26, drag: 0.8, from: 12, wait: 0.4 });
      ring(x, y, 'fire', 28 * p);
    },
    water(x, y, p, box) {
      const base = box ? box.bottom - 2 * u : y + 14 * u;
      burst(x, y, 'water', { n: 52 * p, speed: 74 * p, size: 1.5, life: 1, type: 'drop', g: 150, up: 26, drag: 0.8, floor: base });
      burst(x, base, 'water', { n: 30 * p, speed: 82 * p, size: 1.3, life: 1, type: 'drop', g: 160, dir: -Math.PI / 2, spread: 0.7, drag: 0.6 });
      burst(x, y, 'water', { n: 16 * p, speed: 30, size: 5, life: 0.5, grow: 0.8, alpha: 0.7 });
      for (const i of [0, 1, 2]) ring(x, base, 'water', (18 + i * 11) * p, { flat: 0.28, t: -i * 0.1, life: 0.8 });
      ring(x, y, 'water', 22 * p);
    },
    wind(x, y, p) {
      for (let i = 0; i < 3 + Math.round(p * 2); i++) add({ type: 'slash', x: x + rand(-5, 5) * u, y: y + rand(-6, 6) * u, rot: rand(-1.1, 0.5) + (i % 2 ? Math.PI : 0), size: rand(15, 23) * u * p, color: any(COLOR.wind.slice(0, 3)), life: 0.42, t: -i * 0.065 });
      many(34 * p, () => { const a = rand(0, TAU); const r = rand(4, 18) * u * p; add({ type: 'leaf', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.sin(a) * 80 * u * 0.6, vy: Math.cos(a) * 80 * u * 0.6, swirl: [x, y, 26], drag: 0.7, life: rand(0.7, 1.4), size: rand(0.7, 1.7) * u, color: any(COLOR.wind), rot: rand(0, TAU), vr: rand(-10, 10) }); });
      burst(x, y, 'wind', { n: 22 * p, speed: 90, size: 0.5, life: 0.5, type: 'streak' });
      ring(x, y, 'wind', 30 * p, { flat: 0.45, rot: -0.3 }); ring(x, y, 'wind', 24 * p, { flat: 0.4, rot: 0.5, t: -0.1 });
    },
    earth(x, y, p, box) {
      const base = box ? box.bottom : y + 14 * u;
      burst(x, base, 'earth', { n: 34 * p, speed: 86 * p, size: 2.1 * p, life: 1.2, type: 'shard', g: 190, dir: -Math.PI / 2, spread: 0.9, drag: 0.5, floor: base + u, from: 5 });
      burst(x, y, 'earth', { n: 14 * p, speed: 52, size: 1.4, life: 0.9, type: 'shard', g: 150, floor: base + u });
      burst(x, base, ['#a08a68', '#7d6a4e', '#c0a880'], { n: 18 * p, speed: 34, size: 6, life: 1.2, type: 'smoke', from: 9, drag: 2, up: 8 });
      add({ type: 'glow', x, y: base, color: '#cf9550', size: 14 * u * p, life: 0.3 });
      ring(x, base, 'earth', 34 * p, { flat: 0.25, wide: 2.4 * u });
    },
    electric(x, y, p) {
      const n = 3 + Math.round(p * 2);
      for (let i = 0; i < n; i++) bolt(x + rand(-26, 26) * u, -2 * u, x + rand(-5, 5) * u, y + rand(-4, 8) * u, { t: -i * 0.07, size: 0.6 * u * p, life: 0.34 });
      for (let i = 0; i < 5; i++) { const a = rand(0, TAU); bolt(x, y, x + Math.cos(a) * 20 * u * p, y + Math.sin(a) * 16 * u * p, { t: -rand(0.05, 0.4), size: 0.3 * u, life: 0.22 }); }
      burst(x, y, 'electric', { n: 50 * p, speed: 110 * p, size: 0.5, life: 0.6, type: 'streak', drag: 2.5 });
      add({ type: 'glow', x, y, color: '#fff6a8', size: 16 * u * p, life: 0.3, grow: 0.5 });
      burst(x, y, 'electric', { n: 14 * p, speed: 24, size: 2.6, life: 0.7, from: 9 });
      ring(x, y, 'electric', 26 * p);
    },
  };
  function hit(suit, x, y, power, box) { if (!calm) { open(); HIT[suit](x, y, Math.min(2.2, Math.max(0.6, power)), box); } }

  // ---------- 장면 효과 ----------
  /** 적 그림이 조각조각 흩어진다. 그림의 색을 그대로 쓴다 */
  function dissolve(img, box, suit, power) {
    let pts = [];
    try { // 파일을 직접 연 경우에는 그림의 색을 읽을 수 없어 속성 색으로
      const w = 44; const h = Math.round((44 * box.height) / box.width); const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data;
      for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 120) pts.push([(i % w) / w, Math.floor(i / w) / h, `#${[0, 1, 2].map((k) => d[i * 4 + k].toString(16).padStart(2, '0')).join('')}`]);
    } catch { pts = Array.from({ length: 500 }, () => [rand(0.15, 0.85), rand(0.1, 0.98), any(COLOR[suit])]); }
    const cx = box.left + box.width / 2; const cy = box.top + box.height * 0.6; const keep = Math.min(1, (520 * q) / pts.length);
    for (const [a, b, color] of pts) {
      if (Math.random() > keep) continue;
      const x = box.left + a * box.width; const y = box.top + b * box.height; const s = rand(0.5, 1.5) * power;
      add({ type: 'shard', x, y, vx: ((x - cx) * 2.4 + rand(-12, 12) * u) * s, vy: ((y - cy) * 1.6 - rand(6, 34) * u) * s, g: 50 * u, drag: 1.1, life: rand(0.7, 1.6), t: -rand(0, 0.16) - (1 - b) * 0.12, size: rand(0.5, 1.15) * u, rot: rand(0, TAU), vr: rand(-10, 10), color });
    }
    burst(cx, cy, suit, { n: 40 * power, speed: 70, size: 3, life: 0.8 });
    ring(cx, cy, '#ffffff', 34 * power); ring(cx, cy, suit, 46 * power, { t: -0.08 });
  }
  function firework(x, y, color) {
    const c = color || any(PARTY);
    const y0 = innerHeight;
    many(16, (i, m) => { const k = i / m; add({ type: 'glow', x: x + rand(-0.3, 0.3) * u, y: y0 + (y - y0) * k, color: '#ffe9b0', size: 0.7 * u, life: 0.28, t: -0.45 * k ** 0.6 }); });
    later(450, () => {
      many(64, (i, m) => { const a = (i / m) * TAU; const v = rand(0.72, 1) * 44 * u; add({ type: 'streak', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 16 * u, drag: 1.7, life: rand(1, 1.7), size: 0.55 * u, color: i % 4 ? c : '#ffffff', long: 1.6 }); });
      add({ type: 'glow', x, y, color: '#ffffff', size: 13 * u, life: 0.3 }); twinkle(x, y, 'gold', 14, 16, { t: -rand(0.5, 1), vy: 5 * u });
    });
  }
  const confetti = (n, box) => many(n, () => add({ type: 'paper', x: rand(box.left, box.left + box.width), y: box.top - rand(0, 30) * u, vy: rand(16, 34) * u, vx: rand(-5, 5) * u, life: rand(3, 5), t: -rand(0, 1.8), size: rand(0.6, 1.1) * u, rot: rand(0, TAU), vr: rand(-4, 4), color: any(PARTY) }));
  function meteors(box, n) {
    many(n, () => { const v = rand(120, 190) * u; add({ type: 'streak', x: rand(box.left + box.width * 0.2, box.left + box.width * 1.15), y: box.top - 4 * u, vx: -v * 0.72, vy: v * 0.5, life: rand(0.5, 0.9), t: -rand(0, 0.9), size: rand(0.3, 0.7) * u, color: any(COLOR.star), long: 4 }); });
    twinkle(box.left + box.width / 2, box.top + box.height * 0.28, 'star', n * 2, 30);
  }

  // 늘 떠다니는 입자: 적의 속성에 맞춰 아주 조금씩
  function float() {
    const { suit, box, boss } = mood; const x = rand(box.left - box.width * 0.35, box.right + box.width * 0.35); const base = box.bottom;
    if (boss && Math.random() < 0.5) add({ type: 'smoke', x: rand(box.left, box.right), y: base - rand(0, box.height * 0.5), vy: -7 * u, vx: rand(-3, 3) * u, color: any(COLOR.dark.slice(1)), size: rand(2.5, 5) * u, life: 2.2, alpha: 0.5 });
    if (suit === 'fire') add({ type: 'glow', x, y: base - rand(0, 10) * u, vy: -rand(8, 20) * u, vx: rand(-4, 4) * u, color: any(COLOR.fire.slice(1)), size: rand(0.5, 1.1) * u, life: rand(1.2, 2.4) });
    else if (suit === 'water') add({ type: 'ring', x, y: base - rand(0, 24) * u, vy: -rand(4, 9) * u, color: COLOR.water[1], size: rand(0.6, 1.5) * u, wide: 0.25 * u, life: rand(1.4, 2.6) });
    else if (suit === 'wind') add({ type: 'leaf', x: box.left - box.width * 0.6, y: rand(box.top, base), vx: rand(16, 32) * u, vy: rand(-4, 5) * u, color: any(COLOR.wind.slice(1)), size: rand(0.5, 1.1) * u, life: rand(1.6, 2.8), vr: rand(-5, 5), rot: rand(0, TAU) });
    else if (suit === 'earth') add({ type: 'smoke', x, y: base - rand(0, 2) * u, vy: -rand(1, 4) * u, vx: rand(-4, 4) * u, color: '#a08a68', size: rand(1.2, 2.6) * u, life: rand(1.4, 2.4), alpha: 0.6 });
    else if (Math.random() < 0.35) bolt(x, rand(box.top + box.height * 0.2, base), x + rand(-7, 7) * u, rand(box.top, base), { size: 0.18 * u, life: 0.16 });
    else add({ type: 'glow', x, y: rand(box.top, base), vy: -rand(1, 6) * u, color: '#ffe14a', size: rand(0.4, 0.9) * u, life: 0.7 });
  }
  function ambient(next) { if (calm) return; mood = next && next.box.width ? next : null; if (mood) { open(); if (!raf) { prev = performance.now(); raf = requestAnimationFrame(tick); } } }

  /** 흔들림. power 1 이 보통 */
  function shake(el, power, ms) {
    if (calm || !el) return;
    const d = 0.9 * u * power; const steps = Array.from({ length: 9 }, (_, i) => { const k = 1 - i / 8; return { transform: `translate(${rand(-1, 1) * d * k}px, ${rand(-1, 1) * d * k}px) rotate(${rand(-0.25, 0.25) * power * k}deg)` }; });
    steps[0] = { transform: 'none' }; steps[8] = { transform: 'none' };
    el.animate(steps, { duration: ms || 420, easing: 'linear' });
  }
  const clear = () => { list = []; };

  root.SE_FX = { calm, burst, ring, veil, rays, beam, twinkle, bolt, trail, hit, dissolve, firework, confetti, meteors, ambient, shake, clear, unit: () => innerHeight / 100, count: () => list.length, quality: () => q };
})(globalThis);
