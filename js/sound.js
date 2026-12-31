/* 별빛 원정대 - 효과음
 * sound/*.mp3 를 한꺼번에 받아 두고 바로 재생합니다 (tools/sounds/build.py 가 만든 파일).
 *   SE_SOUND.play('heal', { vol, rate, delay })  같은 이름이 여러 개면(hit-fire-1, -2) 번갈아
 *   SE_SOUND.beat(true)                           위기일 때의 심장 소리 켜기/끄기
 * 브라우저는 화면을 한 번 누른 뒤에야 소리를 허락하므로, 그 전의 소리는 그냥 넘어갑니다. */
(function (root) {
  const KEY = 'starlight/sound';
  const V = root.SE_CONFIG.version;
  // 이름: 파일 개수 (2 이상이면 name-1, name-2 …)
  const FILES = {
    tap: 1, pick: 1, unpick: 1, page: 1, shut: 1, nope: 1, throw: 3, deal: 4, reveal: 1, shuffle: 1, offer: 1,
    myturn: 1, turn: 1, help: 1, join: 1, gone: 1, start: 1,
    'cast-fire': 1, 'cast-water': 1, 'cast-wind': 1, 'cast-earth': 1, 'cast-electric': 1,
    'hit-fire': 2, 'hit-water': 2, 'hit-wind': 2, 'hit-earth': 2, 'hit-electric': 2, heavy: 1, strong: 1, weak: 1, blast: 1,
    heal: 1, supply: 1, weaken: 1, combo: 1, taunt: 1, star: 1, rainbow: 1, boomerang: 1, wall: 1, mage: 1, hex: 1, brew: 1, gamble: 1, scout: 1, give: 1, step: 1,
    slime: 1, goblin: 1, skeleton: 1, lizard: 1, orc: 1, imp: 1, knight: 1, lich: 1, vampire: 1, dragon: 1, leviathan: 1, archdemon: 1, boss: 1,
    land: 1, stomp: 1, 'boss-in': 1, warn: 1, lunge: 1, block: 2, dizzy: 1, defeat: 1, 'defeat-big': 1, 'defeat-boss': 1, recruit: 1,
    crisis: 1, heart: 1, revive: 1, win: 1, lose: 1, firework: 2, team: 1, ready: 1, 'count-1': 1, 'count-2': 1, 'count-3': 1, strike: 1,
    witch: 1, clown: 1, thief: 1, steal: 1, crash: 1, fallen: 1, shelter: 1, choose: 1,
  };
  // 손패 기기에서 쓰는 것부터 받는다
  const FIRST = ['tap', 'pick', 'unpick', 'throw', 'deal', 'myturn', 'offer', 'nope', 'page', 'shut', 'help', 'join', 'steal', 'choose'];

  let pref = { on: true, vol: 0.8 };
  try { pref = { ...pref, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* 저장 불가 환경 */ }
  let ctx = null; let out = null; let beatTimer = 0;
  let all = false;   // 큰 화면과 한 기기 모드는 전부, 손패 기기는 FIRST 만 받는다
  const data = {};   // 파일 → AudioBuffer
  const last = {};   // 이름 → 방금 쓴 번호
  const heard = [];  // 시험용: 재생한 이름

  function setup() {
    const Ctx = root.AudioContext || root.webkitAudioContext;
    if (ctx || !Ctx) return;
    ctx = new Ctx({ latencyHint: 'interactive' });
    out = ctx.createGain();
    const squeeze = ctx.createDynamicsCompressor(); // 여러 소리가 겹쳐도 찢어지지 않게
    squeeze.threshold.value = -10; squeeze.ratio.value = 6; squeeze.attack.value = 0.002; squeeze.release.value = 0.2;
    out.connect(squeeze); squeeze.connect(ctx.destination);
    level();
    fill(FIRST);
    if (all) fill(Object.keys(FILES));
  }
  function fill(names) {
    const queue = names.flatMap((n) => (FILES[n] > 1 ? Array.from({ length: FILES[n] }, (_, i) => `${n}-${i + 1}`) : [n]));
    const next = async () => {
      const f = queue.shift();
      if (!f) return;
      if (f in data) { next(); return; }
      data[f] = null; // 받는 중
      try {
        const r = await fetch(`sound/${f}.mp3?v=${V}`);
        if (r.ok) data[f] = await new Promise((ok, no) => { r.arrayBuffer().then((b) => ctx.decodeAudioData(b, ok, no), no); });
      } catch { /* 못 받은 소리는 없이 진행 */ }
      next();
    };
    for (let i = 0; i < 6; i++) next();
  }
  /** 큰 화면이 쓰는 소리까지 모두 받기 */
  function full() { if (!all) { all = true; if (ctx) fill(Object.keys(FILES)); } }
  const level = () => { if (out) out.gain.value = pref.on ? pref.vol ** 1.5 * 1.15 : 0; };

  function wake() {
    setup();
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  for (const type of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(type, wake, { capture: true, passive: true });

  function play(name, opt) {
    const { vol = 1, rate = 1, delay = 0 } = opt || {};
    const n = FILES[name];
    if (!n) return;
    heard.push(name); if (heard.length > 400) heard.shift();
    if (!ctx || ctx.state !== 'running' || !pref.on || document.hidden) return;
    let f = name;
    if (n > 1) { last[name] = ((last[name] || 0) + 1 + (n > 2 ? Math.floor(Math.random() * (n - 1)) : 0)) % n; f = `${name}-${last[name] + 1}`; }
    if (!data[f]) return;
    const src = ctx.createBufferSource(); const gain = ctx.createGain();
    src.buffer = data[f]; src.playbackRate.value = rate * (n > 1 ? 0.96 + Math.random() * 0.08 : 1);
    gain.gain.value = vol;
    src.connect(gain); gain.connect(out);
    src.start(ctx.currentTime + delay);
  }

  function beat(on) {
    if (on === !!beatTimer) return;
    clearInterval(beatTimer); beatTimer = 0;
    if (on) { const b = () => play('heart'); b(); beatTimer = setInterval(b, 900); }
  }

  function set(next) {
    Object.assign(pref, next);
    try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch { /* 저장 불가 환경 */ }
    level();
    for (const b of document.querySelectorAll('.snd')) b.setAttribute('aria-pressed', String(pref.on));
  }
  const toggle = () => { set({ on: !pref.on }); play('tap'); };

  // 단추: 켜고 끄기. 크기는 메뉴에서
  const { icon } = root.SE_ART;
  root.SE_SPEAKER = () => `<button type="button" class="snd" data-do="sound" aria-label="소리" aria-pressed="${pref.on}">${icon('sound')}${icon('mute')}</button>`;
  const slider = () => `<label class="vol">${icon('sound')}<input type="range" name="vol" min="0" max="100" step="5" value="${pref.on ? Math.round(pref.vol * 100) : 0}" aria-label="소리 크기"></label>`;
  document.addEventListener('input', (ev) => { if (ev.target.name === 'vol') { const vol = Number(ev.target.value) / 100; set({ on: vol > 0, vol: vol || pref.vol }); } });
  document.addEventListener('change', (ev) => { if (ev.target.name === 'vol') play('myturn'); });

  root.SE_SOUND = { play, beat, toggle, on: () => pref.on, slider, heard, full, ready: () => Object.values(data).filter(Boolean).length, files: FILES };
})(globalThis);
