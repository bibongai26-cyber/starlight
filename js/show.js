/* 별빛 원정대 - 장면 연출
 * 엔진이 돌려준 events 를 차례대로 장면으로 보여 준다. 화면에는 행동하기 전의 전장이 그려져 있어야 한다.
 *   const show = SE_SHOW.create(전장 요소)
 *   show.run({ before, after, events, redraw, done })   끝나면 done. redraw 는 행동한 뒤의 전장을 그리는 함수
 *   show.intro(state)                                    첫 적이 나타나는 장면 (기다리지 않아도 됨)
 *   show.stop()                                          바로 멈춤 (done 을 부르지 않음)
 * 전장을 누르면 남은 장면을 건너뛴다. 소리와 입자는 sound.js 와 fx.js */
(function (root) {
  const CONFIG = root.SE_CONFIG;
  const E = root.SE_ENGINE;
  const FX = root.SE_FX;
  const { icon } = root.SE_ART;
  const sfx = (name, opt) => root.SE_SOUND.play(name, opt);
  const OUT = 'cubic-bezier(.2,.8,.3,1)'; const IN = 'cubic-bezier(.6,0,.9,.4)'; const BOUNCE = 'cubic-bezier(.3,1.6,.5,1)';

  // 카드와 글자가 날아다니는 층
  const layers = {};
  function fly(id = 'fly') { // fly: 카드 (입자 아래), say: 글자와 숫자 (입자 위)
    if (!layers[id]) { const d = document.createElement('div'); d.id = id; d.setAttribute('aria-hidden', 'true'); document.body.append(d); layers[id] = d; }
    return layers[id];
  }
  const clearFly = () => { for (const d of Object.values(layers)) d.textContent = ''; };
  function put(html, cls, x, y) {
    const n = document.createElement('div');
    n.className = cls; n.innerHTML = html;
    n.style.left = `${x}px`; n.style.top = `${y}px`;
    fly(/^(stamp|title|num|pop)/.test(cls) ? 'say' : 'fly').append(n);
    return n;
  }
  const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  /** 움직이고 나서 사라지는 요소 */
  const once = (n, frames, opt) => { const a = n.animate(frames, { fill: 'both', ...opt }); a.finished.then(() => n.remove(), () => n.remove()); return a; };

  function create(el) {
    let tail = null; // 끝난 장면의 여운 (승리의 불꽃놀이)
    let R = null; // 지금 돌아가는 장면 { skip, dead, wake, anims }
    const $ = (s) => el.querySelector(s);
    const $$ = (s) => [...el.querySelectorAll(s)];

    // ---------- 자리 ----------
    const stageBox = () => el.getBoundingClientRect();
    function foeBox() {
      const img = $('.monster'); const r = img && img.getBoundingClientRect();
      if (r && r.height > 20) return r;
      const s = $('.scene').getBoundingClientRect(); const h = s.height * 0.6;
      return { left: s.left + s.width / 2 - h / 2, right: s.left + s.width / 2 + h / 2, top: s.bottom - h - 20, bottom: s.bottom - 20, width: h, height: h };
    }
    /** 그 사람의 자리: 큰 화면은 이름표, 한 기기 모드는 능선의 사람 그림 */
    function seat(i) {
      const n = $$('.plates li')[i] || $$('.party span')[i];
      return n ? n.getBoundingClientRect() : stageBox();
    }
    const seatNodes = (i) => [$$('.plates li')[i], $$('.party span')[i]].filter(Boolean);
    const pile = (i) => { const n = $$('.piles span')[i]; return center(n ? n.getBoundingClientRect() : stageBox()); };
    const scale = () => foeBox().height / (36 * FX.unit()); // 작은 화면에서는 효과도 작게
    const cardW = () => Math.min(15 * FX.unit(), foeBox().height * 0.44);

    // ---------- 시간 ----------
    const wait = (ms) => new Promise((ok, no) => {
      const run = R;
      if (!run || run.dead) { no(new Error('stop')); return; }
      if (run.skip) { ok(); return; }
      const end = () => { clearTimeout(t); run.wake.delete(end); if (run.dead) no(new Error('stop')); else ok(); };
      const t = setTimeout(end, FX.calm ? ms * 0.7 : ms);
      run.wake.add(end);
    });
    /** 조금 뒤에 할 일 (건너뛰면 하지 않는다) */
    const at = (ms, f) => { const run = R; setTimeout(() => { if (run && !run.skip && !run.dead) f(); }, ms); };
    const say = (name, opt) => { if (R && !R.skip && !R.dead) sfx(name, opt); };
    function anim(node, frames, opt) {
      if (!node || !R || R.skip) return;
      const easing = frames.length > 2 ? 'linear' : OUT; // 중간 동작이 있으면 정한 때에 정확히 (소리와 맞추려고)
      const a = node.animate(FX.calm ? frames.map(({ opacity }) => (opacity === undefined ? {} : { opacity })) : frames, typeof opt === 'number' ? { duration: opt, easing } : { easing, ...opt });
      R.anims.push(a);
    }
    const quake = (power, ms) => { if (R && !R.skip) FX.shake(el, power * Math.min(1.4, scale()), ms); };

    // ---------- 글자와 그림 ----------
    function stamp(html, cls, ms, high) {
      const s = $('.scene').getBoundingClientRect();
      if (!R || R.skip) return;
      const n = put(html, `stamp ${cls || ''}`, s.left + s.width / 2, s.top + s.height * (high || 0.5));
      once(n, [{ transform: 'translate(-50%,-50%) scale(2.6) rotate(-6deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(.94) rotate(-6deg)', opacity: 1, offset: 0.16 }, { transform: 'translate(-50%,-50%) scale(1) rotate(-6deg)', opacity: 1, offset: 0.24 },
        { transform: 'translate(-50%,-50%) scale(1.03) rotate(-6deg)', opacity: 1, offset: 0.8 }, { transform: 'translate(-50%,-60%) scale(1.1) rotate(-6deg)', opacity: 0 }], { duration: ms || 1100, easing: 'ease-out' });
    }
    /** 이름이 가로질러 지나가는 등장 자막 */
    function title(small, big, cls, ms) {
      const s = $('.scene').getBoundingClientRect();
      if (!R || R.skip) return;
      const n = put(`<small>${small}</small><b>${big}</b>`, `title ${cls}`, s.left, s.top + s.height * (cls === 'boss' ? 0.6 : 0.66)); n.style.width = `${s.width}px`;
      once(n, [{ opacity: 0, clipPath: 'inset(0 50% 0 50%)' }, { opacity: 1, clipPath: 'inset(0 0 0 0)', offset: 0.18 }, { opacity: 1, clipPath: 'inset(0 0 0 0)', offset: 0.82 }, { opacity: 0, clipPath: 'inset(0 0 0 0)' }], { duration: ms, easing: 'ease-out' });
    }
    function number(text, x, y, cls, ms) {
      if (!R || R.skip) return;
      const n = put(text, `num ${cls || ''}`, x, y);
      once(n, [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-62%) scale(1.25)', opacity: 1, offset: 0.16 }, { transform: 'translate(-50%,-60%) scale(1)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%,-90%) scale(1)', opacity: 1, offset: 0.72 }, { transform: 'translate(-50%,-140%) scale(.9)', opacity: 0 }], { duration: ms || 1100, easing: 'ease-out' });
    }
    /** 효과 그림이 떠올랐다가 to 로 날아간다 */
    function pop(name, from, to, cls, ms) {
      if (!R || R.skip) return;
      const n = put(icon(name), `pop ${cls || ''}`, from.x, from.y); const t = to || from;
      const d = `translate(calc(-50% + ${t.x - from.x}px), calc(-50% + ${t.y - from.y}px))`;
      once(n, [{ transform: 'translate(-50%,-50%) scale(0)', opacity: 0 }, { transform: 'translate(-50%,-70%) scale(1.25)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-66%) scale(1)', opacity: 1, offset: 0.5 }, { transform: `${d} scale(${to ? 0.45 : 1.1})`, opacity: to ? 0.9 : 0 }], { duration: ms || 700, easing: 'ease-in-out' });
    }

    // ---------- 카드 ----------
    const suitOf = (c) => c.suit || (c.kind === 'skill' ? 'star' : 'gold');
    function cardNode(card, w, opt) {
      const { back, suit, secret, luck } = opt || {}; // secret: 합체는 종류도 비밀이었던 카드, luck: 쉼터에서 받는 무작위 스킬
      const face = root.SE_HAND.face(suit ? { ...card, suit } : card);
      const n = put(`<div class="flip ${back ? 'closed' : ''}">${face}${back ? `<div class="cardback">${secret || luck ? icon(luck ? 'lucky' : 'team') : `${icon('ally')}<b>${card.suit ? '숫자' : '효과'}</b>`}</div>` : ''}</div>`, 'flycard', 0, 0);
      n.style.setProperty('--w', `${w}px`);
      return n;
    }
    const pose = (p, s, r) => `translate(${p.x}px, ${p.y}px) translate(-50%,-50%) scale(${s}) rotate(${r || 0}deg)`;
    /** 카드가 from 에서 to 로. 위로 살짝 휘어 난다 */
    function toss(n, from, to, opt) {
      const { s0 = 0.35, s1 = 1, r0 = -30, r1 = 0, ms = 360, delay = 0, lift = 8 } = opt || {};
      const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) + Math.abs(from.y - to.y) * 0.3 - lift * FX.unit() * scale() };
      const a = n.animate([{ transform: pose(from, s0, r0), opacity: 0 }, { transform: pose(from, s0, r0), opacity: 1, offset: 0.05 }, { transform: pose(mid, (s0 + s1) / 2 + 0.1, (r0 + r1) / 2), offset: 0.55 }, { transform: pose(to, s1, r1) }], { duration: FX.calm ? 1 : ms, delay, easing: OUT, fill: 'both' });
      R.anims.push(a);
      return a;
    }
    function flip(n, delay) {
      const f = n.querySelector('.flip');
      at(delay || 0, () => { f.classList.remove('closed'); const r = n.getBoundingClientRect(); const c = center(r); FX.twinkle(c.x, c.y, 'gold', 8, 5 * scale()); });
    }
    /** 카드들을 한 줄로 세울 자리 */
    function row(n, w, y) {
      const s = stageBox(); const gap = Math.min(w * 1.12, (s.width * 0.9 - w) / Math.max(1, n - 1));
      return Array.from({ length: n }, (_, i) => ({ x: s.left + s.width / 2 + (i - (n - 1) / 2) * gap, y }));
    }
    /** 낸 카드를 모두에게 보여 준다. items: [{ player, card, back, suit }] */
    async function gather(items, y, hold) {
      const w = cardW() * (items.length > 6 ? 0.8 : 1); const spots = row(items.length, w, y);
      let hidden = 0;
      const cards = items.map((it, i) => {
        const n = cardNode(it.card, w, it); const from = center(seat(it.player));
        toss(n, from, spots[i], { delay: i * 70, r0: i % 2 ? 30 : -30, r1: (i - (items.length - 1) / 2) * 3 });
        at(i * 70, () => { say('throw', { vol: 0.8 }); FX.burst(from.x, from.y, 'gold', { n: 8, speed: 24, size: 1, life: 0.4 }); });
        if (it.back) hidden++;
        return { ...it, node: n, spot: spots[i] };
      });
      await wait(300 + items.length * 70);
      if (hidden) { // 동료가 보탠 카드는 이때 처음 공개
        cards.filter((c) => c.back).forEach((c, i) => flip(c.node, i * 90));
        say('reveal');
        await wait(360 + hidden * 90);
      }
      await wait(hold);
      return cards;
    }

    // ---------- 적 ----------
    const foeOf = (state) => state.enemies[state.enemyIndex];
    const voice = (enemy, opt) => say(enemy.foe, opt);
    const ruler = (enemy) => enemy.tier === 'ruler';
    const strongOne = (enemy) => ['fallen', 'ascendant'].includes(enemy.tier); // 하늘에서 떨어지며 나타나는 센 적
    /** 맞는 순간: 하얗게 번쩍이며 밀려난다 */
    function hurt(power) {
      const k = 2.2 * power * FX.unit() * scale();
      anim($('.monster'), [{ transform: 'none', filter: 'brightness(4) saturate(.2)' }, { transform: `translate(${k}px, ${-k * 0.5}px) rotate(${2.4 * power}deg) scale(.95)`, filter: 'brightness(2.4) saturate(.5)', offset: 0.18 }, { transform: `translate(${-k * 0.6}px,0) rotate(${-1.6 * power}deg)`, filter: 'none', offset: 0.45 }, { transform: 'none', filter: 'none' }], 420);
    }
    function setHp(enemy, hp) {
      const pct = `${(100 * Math.max(0, hp)) / enemy.maxHp}%`;
      const [loss, fill, text] = [$('.hp-loss'), $('.hp-fill'), $('.hp strong')];
      if (!fill) return;
      const from = parseInt(text.textContent, 10) || 0; const run = R; const t0 = performance.now();
      fill.style.width = pct; setTimeout(() => { loss.style.width = pct; }, 260);
      const label = text.querySelector('.icon').outerHTML;
      const step = (t) => { if (R !== run) return; const k = Math.min(1, (t - t0) / 320); text.innerHTML = `${label}${Math.round(from + (hp - from) * k)}`; if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
      anim($('.hp'), [{ transform: 'none' }, { transform: 'scale(1.02,1.18)', offset: 0.2 }, { transform: 'none' }], 320);
    }
    /** 새 적이 나타난다 */
    async function enter(enemy) {
      const wrap = $('.monster-wrap'); const img = $('.monster'); const name = $('.foe h2'); const u = FX.unit(); const k = scale(); const sign = $('.sign');
      if (sign) sign.style.visibility = 'hidden'; // 장난꾸러기 푯말은 적이 나타난 뒤에 떨어진다
      if (img && !img.complete) await Promise.race([img.decode().catch(() => {}), wait(1200)]);
      const b = foeBox(); const c = center(b); const s = stageBox();
      const show = (frames, opt) => anim(wrap, frames, opt);
      if (ruler(enemy)) {
        // 어두워지고, 심장이 두 번 뛰고, 번개와 함께 마왕
        say('boss-in');
        FX.veil(s, '#020308', 0.88, 2.9, 0.12);
        show([{ opacity: 0, filter: 'brightness(0)' }, { opacity: 0, filter: 'brightness(0)', offset: 0.25 }, { opacity: 1, filter: 'brightness(0)', offset: 0.5 }, { opacity: 1, filter: 'brightness(0)', offset: 0.54, transform: 'scale(1.3)' }, { opacity: 1, filter: 'brightness(3)', offset: 0.57, transform: 'scale(1.12)' }, { opacity: 1, filter: 'none', transform: 'none' }], { duration: 2900, easing: 'linear' });
        for (const t of [0, 800]) at(t, () => { quake(0.7, 300); FX.ring(c.x, b.bottom, 'dark', 60 * k, { flat: 0.2, life: 0.9 }); FX.burst(c.x, b.bottom, 'dark', { n: 24, speed: 26, size: 5, life: 1.4, type: 'smoke', up: 20, from: 14 }); });
        await wait(1600);
        FX.veil(s, '#e6dcff', 0.6, 0.6, 0.05); quake(3, 900);
        for (let i = 0; i < 6; i++) { const x = s.left + s.width * (0.12 + 0.15 * i); FX.bolt(x, s.top, x + (Math.random() - 0.5) * 20 * u, b.bottom, { t: -i * 0.09, size: 0.6 * u, life: 0.4, color: '#b79cff' }); }
        FX.burst(c.x, c.y, 'dark', { n: 70, speed: 100, size: 4, life: 1.2 }); FX.ring(c.x, c.y, 'dark', 90 * k, { life: 1 }); FX.ring(c.x, c.y, '#ffffff', 60 * k, { life: 0.7 });
        title(enemy.tierName, enemy.name, 'boss', 1900);
        await wait(1700);
      } else if (strongOne(enemy)) {
        const mid = enemy.tier === 'fallen'; // 중간보스: 먼저 어두워진다
        if (mid) { say('warn'); FX.veil(s, '#120308', 0.7, 1.9, 0.2); show([{ opacity: 0 }, { opacity: 0 }], 450); await wait(450); }
        show([{ opacity: 1, transform: `translateY(${-(b.bottom - s.top) - 40}px) scale(1.15)`, easing: IN }, { opacity: 1, transform: 'translateY(0) scale(1.08,.9)', offset: 0.42, easing: OUT }, { transform: 'translateY(-2.5%) scale(.98,1.04)', offset: 0.6 }, { transform: 'none' }], 760);
        await wait(300);
        say('stomp'); quake(mid ? 2.8 : 2, 520); if (mid) { FX.veil(s, '#c2371f', 0.35, 0.6, 0.05); FX.ring(c.x, b.bottom, '#ffffff', 84 * k, { flat: 0.22, life: 0.9 }); }
        FX.burst(c.x, b.bottom, 'dust', { n: 34, speed: 46, size: 6, life: 1.1, type: 'smoke', from: 10, up: 8 }); FX.burst(c.x, b.bottom, 'earth', { n: 20, speed: 70, size: 1.4, life: 1, type: 'shard', g: 160, dir: -Math.PI / 2, spread: 1, floor: b.bottom + u });
        FX.ring(c.x, b.bottom, enemy.suit, 60 * k, { flat: 0.22, life: 0.8 });
        await wait(330);
        voice(enemy); FX.burst(c.x, c.y, enemy.suit, { n: 40, speed: 60, size: 3, life: 0.9 }); FX.ring(c.x, c.y, enemy.suit, 50 * k);
        anim(img, [{ transform: 'none' }, { transform: 'scale(1.09)', offset: 0.3 }, { transform: 'scale(1.07) rotate(-1.5deg)', offset: 0.5 }, { transform: 'scale(1.07) rotate(1.5deg)', offset: 0.7 }, { transform: 'none' }], 700);
        title(enemy.tierName, enemy.name, `suit-${enemy.suit}`, mid ? 1700 : 1300);
        await wait(mid ? 1150 : 850);
      } else {
        const air = wrap.classList.contains('fly'); const dx = (s.right - c.x) * 0.9;
        if (air) show([{ opacity: 0, transform: `translate(${dx}px,-30%) scale(.5) rotate(25deg)` }, { opacity: 1, transform: `translate(${-dx * 0.18}px,-16%) scale(1.05) rotate(-9deg)`, offset: 0.6 }, { transform: 'none' }], 720);
        else show([{ opacity: 1, transform: `translate(${dx}px,0)` }, { transform: `translate(${dx * 0.62}px,-34%) rotate(-8deg)`, offset: 0.22 }, { transform: `translate(${dx * 0.36}px,0) scale(1.06,.9)`, offset: 0.42 }, { transform: `translate(${dx * 0.15}px,-26%) rotate(-5deg)`, offset: 0.64 }, { transform: 'translate(0,0) scale(1.12,.84)', offset: 0.84 }, { transform: 'none' }], { duration: 760, easing: 'linear' });
        if (!air) { at(300, () => { say('land', { vol: 0.6 }); FX.burst(c.x + dx * 0.36, b.bottom, 'dust', { n: 10, speed: 24, size: 3.4, life: 0.7, type: 'smoke' }); }); at(620, () => { say('land'); quake(0.6, 240); FX.burst(c.x, b.bottom, 'dust', { n: 18, speed: 34, size: 4, life: 0.8, type: 'smoke' }); }); }
        await wait(640);
        voice(enemy); FX.burst(c.x, c.y, enemy.suit, { n: 26, speed: 46, size: 2.6, life: 0.8 }); FX.ring(c.x, c.y, enemy.suit, 36 * k);
        await wait(260);
      }
      anim(name, [{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300);
      if (enemy.prank) {
        if (sign) sign.style.visibility = '';
        anim(sign, [{ transform: 'translateY(-130%) rotate(-14deg)' }, { transform: 'translateY(6%) rotate(5deg)', offset: 0.5 }, { transform: 'translateY(-2%) rotate(-3deg)', offset: 0.72 }, { transform: 'none' }], 620);
        await wait(250);
        say(enemy.prank); if (sign) { const p = center(sign.getBoundingClientRect()); FX.burst(p.x, p.y, 'gold', { n: 24, speed: 50, size: 1.6, life: 0.7 }); FX.ring(p.x, p.y, 'gold', 26 * k); }
        await wait(550);
      }
    }

    // ---------- 사건마다 한 장면 ----------
    // S: { before, after, events, cards: 떠 있는 카드들, fresh(): 행동한 뒤의 전장을 (한 번만) 그린다 }
    const low = () => { const b = foeBox(); return b.top + b.height * 0.74; }; // 카드가 모이는 높이
    const rel = (state, suit) => E.affinity(state, suit, foeOf(state).suit);
    const dropCards = (S) => { S.cards.forEach((c) => c.node.remove()); S.cards = []; };

    /** 막지 못함: 카드가 깨지고 적이 그대로 덮친다 */
    async function broken(S, enemy, me, cards) {
      const k = scale(); const u = FX.unit(); const s = stageBox(); const b = foeBox();
      say('crash'); quake(3, 700); FX.veil(s, '#b3170c', 0.65, 0.8, 0.06);
      cards.forEach((x, i) => { const d = i % 2 ? 1 : -1; once(x.node, [{ transform: pose(x.spot, 1), opacity: 1 }, { transform: pose({ x: x.spot.x + d * (14 + i * 6) * u, y: x.spot.y + 30 * u }, 0.6, d * 260), opacity: 0 }], { duration: 560, easing: 'ease-out' }); FX.burst(x.spot.x, x.spot.y, 'steel', { n: 16, speed: 70, size: 1.4, life: 0.9, type: 'shard', g: 130 }); });
      FX.burst(me.x, me.y, 'red', { n: 50, speed: 90, size: 2.4, life: 0.8 }); FX.ring(me.x, me.y, 'red', 46 * k); FX.ring(me.x, me.y, '#ffffff', 30 * k, { t: -0.06 });
      const n = put('<i></i>', 'gash', me.x, Math.min(me.y - 10 * u, b.bottom - 10 * u)); n.style.scale = '.5'; once(n, [{ clipPath: 'inset(0 0 100% 0)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.12 }, { clipPath: 'inset(0 0 0 0)', opacity: 0 }], { duration: 900 });
      for (const p of seatNodes(S.before.turn)) if (!p.matches('.right')) anim(p, [{ transform: 'none' }, { transform: 'translate(-14px,6px) rotate(-3deg)' }, { transform: 'translate(12px,2px) rotate(3deg)' }, { transform: 'translate(-6px,0)' }, { transform: 'none' }], 480);
      at(180, () => { voice(enemy, { rate: 0.9 }); FX.shake(el, 1.4, 500); });
      await wait(820);
    }

    const SCENE = {
      async play(e, S) {
        const items = [...e.cards.map((card) => ({ player: e.player, card })), ...e.assists.map((h) => ({ player: h.player, card: h.card, back: true }))];
        S.cards = await gather(items, low(), 120);
        if (e.suit) { // 마법사: 카드의 속성이 바뀐다
          say('mage');
          for (const c of S.cards.filter((x) => !x.back && x.card.suit)) {
            const n = cardNode(c.card, parseFloat(c.node.style.getPropertyValue('--w')), { suit: e.suit }); n.style.transform = pose(c.spot, 1); c.node.remove(); c.node = n; c.suit = e.suit;
            FX.burst(c.spot.x, c.spot.y, e.suit, { n: 26, speed: 40, size: 2.4, life: 0.7 }); FX.ring(c.spot.x, c.spot.y, e.suit, 18 * scale());
          }
          await wait(420);
        }
        const skill = S.cards.find((c) => c.card.kind === 'skill');
        if (skill) S.cards = S.cards.filter((c) => c !== skill);
        const star = skill && skill.card.skill === 'wild' && skill;
        if (star) { // 별빛: 하늘에서 별이 쏟아진다
          say('star'); FX.veil(stageBox(), '#0a1530', 0.55, 1.3, 0.25); FX.meteors(stageBox(), 16);
          FX.rays(star.spot.x, star.spot.y, 'star', 60 * scale(), 1.3); FX.twinkle(star.spot.x, star.spot.y, 'star', 26, 12 * scale());
          once(star.node, [{ transform: pose(star.spot, 1), opacity: 1 }, { transform: pose({ x: star.spot.x, y: star.spot.y - 10 * FX.unit() }, 1.3, 8), opacity: 1, offset: 0.5 }, { transform: pose({ x: star.spot.x, y: star.spot.y - 40 * FX.unit() }, 0.2, 90), opacity: 0 }], { duration: 800, easing: 'ease-in' });
          await wait(S.cards.length ? 650 : 950);
        } else if (skill && skill.card.skill === 'rainbow') { // 무지개: 다섯 빛깔이 번지며 모든 카드가 유리해진다
          const p = skill.spot; const k = scale(); const u = FX.unit(); S.rainbow = true;
          say('rainbow'); FX.veil(stageBox(), '#0a1530', 0.5, 1.2, 0.2); FX.rays(p.x, p.y, 'gold', 55 * k, 1.2);
          const hues = ['fire', 'earth', 'electric', 'wind', 'water'];
          hues.forEach((h, i) => at(i * 60, () => { FX.ring(p.x, p.y, h, (24 + i * 13) * k, { life: 0.9, wide: 2.6 * u }); FX.burst(p.x, p.y, h, { n: 14, speed: 50 + i * 12, size: 2, life: 0.8 }); }));
          once(skill.node, [{ transform: pose(p, 1), opacity: 1 }, { transform: pose({ x: p.x, y: p.y - 8 * u }, 1.3, -6), opacity: 1, offset: 0.45 }, { transform: pose({ x: p.x, y: p.y - 14 * u }, 1.8, 0), opacity: 0 }], { duration: 720, easing: 'ease-in' });
          await wait(430);
          S.cards.filter((c) => c.card.suit).forEach((c, i) => at(i * 60, () => { FX.twinkle(c.spot.x, c.spot.y, 'gold', 14, 8 * k); hues.forEach((h, j) => FX.ring(c.spot.x, c.spot.y, h, (10 + j * 3) * k, { t: -j * 0.05 })); }));
          await wait(330);
        } else if (skill) { // 부메랑: 빙글 돌며 앞장서 날아간다. 돌아오는 것은 때린 뒤에 (damage)
          const p = skill.spot; const b = center(foeBox()); say('boomerang', { rate: 1.15 });
          once(skill.node, [{ transform: pose(p, 1), opacity: 1 }, { transform: pose({ x: p.x, y: p.y - 3 * FX.unit() }, 1.15, 180), opacity: 1, offset: 0.3 }, { transform: pose(b, 0.3, 1080), opacity: 0.2 }], { duration: 620, easing: 'ease-in' });
          await wait(S.cards.length ? 380 : 620);
        }
        // 카드마다 배율을 곱한 값을 보여 주고, 그다음 더해서 때린다
        const parts = S.cards.filter((c) => c.card.suit && e.parts[c.card.id] !== undefined);
        if (parts.length > 1 || parts.some((c) => e.parts[c.card.id] !== c.card.value)) {
          parts.forEach((c, i) => {
            const n = e.parts[c.card.id]; const y = c.spot.y - 13 * FX.unit() * scale();
            number(`${n}`, c.spot.x, y, `part ${n % 1 ? 'dec' : ''} ${(S.rainbow ? 'strong' : rel(S.before, c.suit || c.card.suit)) || ''}`, 1200);
            if (i) number('+', (parts[i - 1].spot.x + c.spot.x) / 2, y, 'part dec', 1200);
          });
          await wait(520);
        }
      },
      /** 부메랑으로 돌아올 카드. 때린 뒤에 돌아온다 */
      async back(e, S) { S.back = e; },
      /** 합체 공격: 다 함께 뒤집고, 차례로 날아가 마지막에 폭발 */
      async strike(e, S) {
        const s = stageBox(); say('blast'); FX.veil(s, '#04070c', 0.6, 2.4, 0.15);
        S.cards = await gather(e.picks.map((p) => ({ player: p.player, card: p.card, back: true, secret: true })), low() - 6 * FX.unit() * scale(), 60);
        for (const c of S.cards) { // 각자의 피해를 카드 위에 (동료는 절반)
          const n = E.teamDamagePart(S.before, c); const r = rel(S.before, c.card.suit);
          number(`${n}`, c.spot.x, c.spot.y - 13 * FX.unit() * scale(), `part ${r || ''}`, 1300);
        }
        say('strong');
        await wait(750);
        S.team = true;
      },
      /** 합체 방어: 다 함께 뒤집은 카드가 벽이 되고, 적이 부딪힌다. 다 막으면 튕겨 나가고, 남으면 남은 공격이 보인다 */
      async wall(e, S) {
        const s = stageBox(); const enemy = foeOf(S.before); const k = scale(); const u = FX.unit(); const b = foeBox(); const c = center(b);
        FX.veil(s, '#04070c', 0.5, 2, 0.15);
        const y = low() + 2 * u; const cards = await gather(e.picks.map((p) => ({ player: p.player, card: p.card, back: true, secret: true })), y, 60);
        for (const x of cards) number(`${E.teamBlockPart(S.before, x)}`, x.spot.x, x.spot.y - 13 * u * k, 'part', 1300);
        await wait(700);
        say('lunge'); const dy = Math.max(4 * u, (y - c.y) * 0.45);
        anim($('.monster-wrap'), [{ transform: 'none' }, { transform: `translateY(${-3 * u}px) scale(.94)`, offset: 0.24, easing: IN }, { transform: `translateY(${dy}px) scale(1.3)`, offset: 0.46 }, { transform: `translateY(${-5 * u}px) scale(${e.left ? 0.98 : 0.88}) rotate(${e.left ? 3 : -9}deg)`, offset: 0.68, easing: OUT }, { transform: 'none' }], 760);
        await wait(340);
        const p = { x: s.left + s.width / 2, y: y - 5 * u * k };
        say('wall'); quake(2.6, 600); FX.veil(s, '#ffffff', 0.35, 0.45, 0.05);
        FX.burst(p.x, p.y, 'steel', { n: 80, speed: 120, size: 0.6, life: 0.7, type: 'streak' }); FX.burst(p.x, p.y, 'gold', { n: 40, speed: 70, size: 2.2, life: 0.6 });
        for (let i = 0; i < 3; i++) FX.ring(p.x, p.y, i % 2 ? 'gold' : 'steel', (48 + i * 20) * k, { flat: 0.5, t: -i * 0.07, life: 0.8, wide: 2.4 * u });
        pop('defense', p, null, 'defense', 700); number(`${e.amount}`, p.x, p.y - 16 * u * k, 'team', 1300);
        cards.forEach((x, i) => { const d = i % 2 ? 1 : -1; once(x.node, [{ transform: pose(x.spot, 1), opacity: 1 }, { transform: pose({ x: x.spot.x, y: x.spot.y + 3 * u }, 0.94, d * 6), opacity: 1, offset: 0.35 }, { transform: pose({ x: x.spot.x + d * (6 + i * 3) * u, y: x.spot.y + 34 * u }, 0.7, d * 80), opacity: 0 }], { duration: 760, easing: 'ease-in' }); });
        const n = $('.facts .atk'); if (n) { n.innerHTML = `${icon('attack')}${e.left}`; anim(n, [{ transform: 'scale(1.8)', color: '#ffd23f' }, { transform: 'scale(.9)', offset: 0.5 }, { transform: 'none' }], 480); }
        await wait(700);
        if (e.left) { voice(enemy, { vol: 0.6 }); stamp(`${icon('attack')}아직 ${e.left}!`, 'taunt', 1000); await wait(700); } else { say('dizzy', { vol: 0.7 }); await wait(260); }
      },
      async damage(e, S) {
        const enemy = foeOf(S.before); const b = foeBox(); const c = center(b); const k = scale(); const u = FX.unit();
        const all = S.cards.filter((x) => x.card.suit); const rest = S.cards.filter((x) => !x.card.suit);
        rest.forEach((x) => { FX.twinkle(x.spot.x, x.spot.y, 'gold', 8, 5 * k); once(x.node, [{ transform: pose(x.spot, 1), opacity: 1 }, { transform: pose(x.spot, 1.2), opacity: 0 }], { duration: 240 }); });
        const power = Math.min(2, 0.65 + e.amount / 20) * k; const gap = all.length > 4 ? 90 : 130;
        all.forEach((x, i) => {
          const suit = x.suit || x.card.suit; const to = { x: c.x + (Math.random() - 0.5) * b.width * 0.3, y: b.top + b.height * (0.42 + Math.random() * 0.2) }; const last = i === all.length - 1;
          at(i * gap, () => {
            say(`cast-${suit}`, { vol: 0.8 });
            once(x.node, [{ transform: pose(x.spot, 1), opacity: 1 }, { transform: pose({ x: x.spot.x, y: x.spot.y + 4 * u }, 1.06, 0), opacity: 1, offset: 0.35 }, { transform: pose(to, 0.25, i % 2 ? 50 : -50), opacity: 0.6 }], { duration: 270, easing: IN });
            for (let t = 100; t < 270; t += 24) at(t, () => { const q = ((t - 95) / 175) ** 2; FX.trail(suit, x.spot.x + (to.x - x.spot.x) * q, x.spot.y + (to.y - x.spot.y) * q); });
          });
          at(i * gap + 260, () => {
            FX.hit(suit, to.x, to.y, last ? power : power * 0.75, b); say(`hit-${suit}`, { vol: last ? 1 : 0.75 }); hurt(last ? Math.min(2, power / k) : 0.8); quake(last ? power / k : 0.7);
          });
        });
        await wait(Math.max(0, all.length - 1) * gap + 270);
        S.cards = [];
        if (S.team) {
          say('strike'); FX.veil(stageBox(), '#ffffff', 0.6, 0.7, 0.05); quake(3.4, 800);
          [...new Set(all.map((x) => x.card.suit))].forEach((suit, i) => at(i * 70, () => FX.hit(suit, c.x + (Math.random() - 0.5) * b.width * 0.6, c.y, 1.6 * k, b)));
          for (let i = 0; i < 4; i++) FX.ring(c.x, c.y, i % 2 ? '#ffffff' : 'gold', (50 + i * 22) * k, { t: -i * 0.07, life: 0.9, wide: 2.6 * u });
        } else if (e.amount >= 14) { say('heavy', { vol: Math.min(1, e.amount / 24) }); if (e.hp) FX.veil(stageBox(), '#ffffff', 0.22, 0.35, 0.05); }
        const rels = all.map((x) => (S.rainbow ? 'strong' : rel(S.before, x.suit || x.card.suit)));
        const tone = S.team ? 'team' : rels.includes('strong') ? 'strong' : rels.length && rels.every((r) => r === 'weak') ? 'weak' : '';
        if (tone === 'strong') say('strong', { delay: 0.08 }); else if (tone === 'weak') say('weak', { delay: 0.05 });
        number(`-${e.amount}`, c.x, b.top + b.height * 0.36, `dmg ${tone} ${e.amount >= 14 || S.team ? 'huge' : ''}`, S.team ? 1700 : e.hp ? 1150 : 760);
        setHp(enemy, e.hp);
        await wait(S.team ? 900 : 430);
        if (S.back && S.back.cards.length) { // 부메랑: 낸 카드가 크게 돌아 손으로
          const to = center(seat(S.back.player)); const side = to.x < c.x ? -1 : 1;
          S.back.cards.forEach((card, i) => {
            const n = cardNode(card, cardW() * 0.75); const far = { x: c.x + side * (30 + i * 5) * u * k, y: c.y - 8 * u };
            once(n, [{ transform: pose(c, 0.2, 0), opacity: 0 }, { transform: pose(far, 1, side * 420), opacity: 1, offset: 0.5 }, { transform: pose(to, 0.35, side * 900), opacity: 0.9 }], { duration: 760, delay: i * 90, easing: 'ease-in-out' });
            at(740 + i * 90, () => { say('deal'); FX.burst(to.x, to.y, 'gold', { n: 16, speed: 30, size: 1.3, life: 0.5 }); });
          });
          say('boomerang', { vol: 0.9 }); S.back = null;
          await wait(780 + 90 * all.length);
        }
      },
      async heal(e) {
        const [deck, trash] = [pile(0), pile(1)];
        say('heal'); pop('heal', center(foeBox()), deck, 'heal', 760);
        for (let i = 0; i < Math.min(7, e.count); i++) once(put('', 'cardlet', 0, 0), [{ transform: pose(trash, 0.8, 0), opacity: 0 }, { transform: pose({ x: trash.x + 9 * FX.unit(), y: (trash.y + deck.y) / 2 }, 1.1, 90), opacity: 1, offset: 0.5 }, { transform: pose(deck, 0.7, 180), opacity: 0.2 }], { duration: 460, delay: i * 55, easing: 'ease-in-out' });
        at(380, () => { FX.burst(deck.x, deck.y, 'heal', { n: 30, speed: 34, size: 1.8, life: 0.8 }); FX.ring(deck.x, deck.y, 'heal', 14); });
        await wait(600);
      },
      async draw(e) {
        const deck = pile(0);
        if (!e.draws.length) return;
        say('supply', { vol: 0.7 });
        const n = Math.min(12, e.draws.length); const gap = Math.min(80, 520 / n);
        e.draws.slice(0, n).forEach((d, i) => {
          const to = center(seat(d.player));
          once(put('', 'cardlet', 0, 0), [{ transform: pose(deck, 0.8, 0), opacity: 0 }, { transform: pose({ x: (deck.x + to.x) / 2, y: Math.min(deck.y, to.y) - 4 * FX.unit() }, 1.5, 200), opacity: 1, offset: 0.5 }, { transform: pose(to, 0.8, 360), opacity: 0.4 }], { duration: 420, delay: i * gap, easing: 'ease-in-out' });
          at(i * gap + 400, () => { say('deal', { vol: 0.8 }); FX.burst(to.x, to.y, 'gold', { n: 10, speed: 22, size: 1, life: 0.4 }); });
        });
        await wait(n * gap + 380);
      },
      /** 약화: 적의 무기가 부러지고 힘이 빠진다 */
      async weaken(e) {
        const n = $('.facts .atk'); const p = center((n || el).getBoundingClientRect()); const b = foeBox(); const c = center(b); const k = scale();
        pop('weaken', c, p, 'weaken', 640);
        at(120, () => { FX.burst(c.x, c.y, 'steel', { n: 26, speed: 60, size: 1.3, life: 0.9, type: 'shard', g: 150 }); FX.burst(c.x, c.y, 'dark', { n: 20, speed: 30, size: 3, life: 0.9, type: 'smoke' }); });
        anim($('.monster'), [{ transform: 'none', filter: 'none' }, { transform: 'scale(1.03,.9) translateY(2%)', filter: 'saturate(.35) brightness(.7)', offset: 0.35 }, { transform: 'scale(1.02,.93) rotate(-2deg)', filter: 'saturate(.45) brightness(.8)', offset: 0.65 }, { transform: 'none', filter: 'none' }], 900);
        say('weaken');
        await wait(430);
        FX.burst(p.x, p.y, 'dark', { n: 24, speed: 40, size: 2, life: 0.6 }); FX.ring(p.x, p.y, 'dark', 18 * k);
        if (n) { n.innerHTML = `${icon('attack')}${e.left}`; anim(n, [{ transform: 'translateY(-20%) scale(1.7)', color: '#b79cff' }, { transform: 'translateY(8%) scale(.85)', offset: 0.5 }, { transform: 'none' }], 420); }
        await wait(300);
      },
      async combo() {
        const b = foeBox(); const c = center(b);
        say('combo'); stamp(`${icon('combo')}연격!`, 'combo', 1000);
        for (const r of [-0.7, 0.7]) FX.burst(c.x, c.y, 'gold', { n: 14, speed: 100, size: 0.6, life: 0.4, type: 'streak', dir: r, spread: 0.2 });
        await wait(600);
      },

      async defeated(e, S) {
        const enemy = foeOf(S.before); const b = foeBox(); const c = center(b); const img = $('.monster'); const k = scale(); const wrap = $('.monster-wrap');
        if (ruler(enemy)) {
          say('defeat-boss');
          for (let i = 0; i < 5; i++) at(i * 210, () => { FX.hit(['fire', 'electric', 'earth', 'fire', 'electric'][i], b.left + b.width * (0.2 + 0.6 * Math.random()), b.top + b.height * (0.2 + 0.6 * Math.random()), 1.1 * k, b); hurt(1.2); quake(1.6, 260); });
          FX.rays(c.x, c.y, 'star', 95 * k, 1.8);
          await wait(1080);
          FX.veil(stageBox(), '#ffffff', 0.9, 1.6, 0.12); quake(4, 1000);
          wrap.style.visibility = 'hidden'; FX.dissolve(img, b, 'electric', 1.8); FX.beam(c.x, b.bottom, 'star', 16 * k, 1.6);
          FX.twinkle(c.x, c.y, 'star', 60, 40 * k); for (let i = 0; i < 4; i++) FX.ring(c.x, c.y, i % 2 ? 'star' : 'gold', (60 + 26 * i) * k, { t: -i * 0.12, life: 1.2, wide: 3 * FX.unit() });
          await wait(1000);
          return;
        }
        const big = strongOne(enemy);
        say(big ? 'defeat-big' : 'defeat'); quake(big ? 2.4 : 1.4, 500); FX.veil(stageBox(), '#ffffff', big ? 0.4 : 0.22, 0.45, 0.05);
        FX.dissolve(img, b, enemy.suit, (big ? 1.4 : 1) * k); wrap.style.visibility = 'hidden';
        stamp('처치!', 'dead', 1000);
        await wait(big ? 950 : 750);
      },
      /** 포섭: 적이 카드가 되어 뽑기 더미로 */
      async recruited(e, S) {
        const enemy = foeOf(S.before);
        if (ruler(enemy)) { await SCENE.defeated(e, S); return; }
        const b = foeBox(); const c = center(b); const k = scale(); const deck = pile(0); const wrap = $('.monster-wrap');
        say('recruit'); FX.rays(c.x, c.y, 'gold', 62 * k, 1.5); FX.beam(c.x, b.bottom, 'gold', 13 * k, 1); FX.ring(c.x, c.y, 'gold', 46 * k);
        anim(wrap, [{ transform: 'none', filter: 'none' }, { transform: 'scale(1.08)', filter: 'brightness(2.4) sepia(1)', offset: 0.35 }, { transform: 'scale(.1) rotate(220deg)', filter: 'brightness(4)', opacity: 0.6 }], { duration: 480, easing: 'ease-in', fill: 'forwards' });
        await wait(430);
        const n = cardNode({ id: 'x', kind: 'enemy', suit: enemy.suit, value: enemy.value, name: enemy.name, art: enemy.art }, cardW() * 1.25);
        FX.burst(c.x, c.y, 'gold', { n: 44, speed: 62, size: 2, life: 0.9 }); FX.twinkle(c.x, c.y, 'gold', 20, 16 * k);
        const a = n.animate([{ transform: pose(c, 0.1, -180), opacity: 0 }, { transform: pose(c, 1.15, 6), opacity: 1, offset: 0.26 }, { transform: pose(c, 1), opacity: 1, offset: 0.34 }, { transform: pose(c, 1), opacity: 1, offset: 0.68 }, { transform: pose(deck, 0.12, 200), opacity: 0.8 }], { duration: 1150, easing: 'ease-in-out', fill: 'both' });
        a.finished.then(() => n.remove(), () => n.remove());
        stamp('포섭!', 'join', 1050, 0.2);
        at(1120, () => { FX.burst(deck.x, deck.y, 'gold', { n: 24, speed: 30, size: 1.4, life: 0.6 }); say('deal'); });
        await wait(1150);
      },
      async enemy(e, S) { S.fresh(); await enter(foeOf(S.after)); },

      async turn(e, S) {
        S.fresh(); say('turn');
        const c = center(seat(e.player)); FX.burst(c.x, c.y, 'gold', { n: 20, speed: 34, size: 1.3, life: 0.6 }); FX.ring(c.x, c.y, 'gold', 17);
        for (const n of seatNodes(e.player)) anim(n, [{ transform: n.matches('.right') ? 'scaleX(-1)' : 'none' }, { transform: `${n.matches('.right') ? 'scaleX(-1) ' : ''}translateY(-22%) scale(1.1)`, offset: 0.4 }, { transform: n.matches('.right') ? 'scaleX(-1)' : 'none' }], 420);
        anim($('.banner'), [{ transform: 'translateX(-30%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 280);
        await wait(S.events[S.events.length - 1] === e ? 120 : 380);
      },
      async steal(e, S) {
        S.fresh();
        const sign = $('.sign > .icon'); const from = center((sign || el).getBoundingClientRect()); const to = center(seat(e.player)); const out = { x: stageBox().right + 100, y: from.y };
        say('steal');
        const n = put(`${icon('thief')}<i class="cardlet"></i>`, 'imp', 0, 0);
        once(n, [{ transform: pose(from, 0.7), opacity: 0 }, { transform: pose({ x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 8 * FX.unit() }, 1.1, -14), opacity: 1, offset: 0.25 }, { transform: pose({ x: to.x, y: to.y - 5 * FX.unit() }, 1.1, 8), opacity: 1, offset: 0.42 }, { transform: pose({ x: to.x, y: to.y - 7 * FX.unit() }, 1.2, -8), opacity: 1, offset: 0.55 }, { transform: pose(out, 1, 20), opacity: 1 }], { duration: 1000, easing: 'ease-in-out' });
        const told = () => { S.took = true; if ($('.sign p')) $('.sign p').textContent = S.sign; };
        at(430, () => { told(); n.classList.add('got'); FX.burst(to.x, to.y, 'dust', { n: 14, speed: 26, size: 3, life: 0.6, type: 'smoke' }); for (const p of seatNodes(e.player)) if (!p.matches('.right')) anim(p, [{ transform: 'none' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 260); });
        await wait(900);
      },
      /** 반격 예고: 적이 부풀며 울부짖고, 공격력이 그 사람에게 날아간다 */
      async counter(e, S) {
        S.fresh();
        const enemy = foeOf(S.after); const b = foeBox(); const c = center(b); const to = center(seat(e.player)); const k = scale();
        voice(enemy, { vol: ruler(enemy) ? 1 : 0.9, rate: 0.94 }); say('warn', { vol: 0.8 });
        FX.veil(stageBox(), '#5a0a06', 0.42, 0.9, 0.25);
        anim($('.monster'), [{ transform: 'none', filter: 'none' }, { transform: 'scale(.93,.96) translateY(2%)', offset: 0.18 }, { transform: 'scale(1.14)', filter: 'brightness(1.25) saturate(1.5) drop-shadow(0 0 18px #ff3a1f)', offset: 0.42 }, { transform: 'scale(1.12) rotate(-1.6deg)', offset: 0.56 }, { transform: 'scale(1.12) rotate(1.6deg)', offset: 0.7 }, { transform: 'none', filter: 'none' }], 760);
        at(200, () => { FX.ring(c.x, c.y, 'red', 42 * k); FX.burst(c.x, c.y, 'red', { n: 26, speed: 56, size: 2.4, life: 0.7 }); quake(1.1, 340); });
        if (R && !R.skip) {
          const n = put(`${icon('attack')}${e.attack}`, 'num claw', 0, 0);
          once(n, [{ transform: pose(c, 0.2), opacity: 0 }, { transform: pose({ x: c.x, y: c.y - 4 * FX.unit() }, 1.5, -6), opacity: 1, offset: 0.34 }, { transform: pose({ x: c.x, y: c.y - 4 * FX.unit() }, 1.4, -6), opacity: 1, offset: 0.6 }, { transform: pose(to, 0.5), opacity: 0.9 }], { duration: 800, delay: 160, easing: 'ease-in' });
        }
        await wait(930);
        FX.burst(to.x, to.y, 'red', { n: 20, speed: 40, size: 1.4, life: 0.5 }); say('block', { vol: 0.35, rate: 1.3 });
        for (const p of seatNodes(e.player)) if (!p.matches('.right')) anim(p, [{ transform: 'none' }, { transform: 'translateX(-9px) rotate(-1deg)' }, { transform: 'translateX(9px) rotate(1deg)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], 300);
      },
      async noCounter() {
        const b = foeBox(); say('dizzy');
        anim($('.monster'), [{ transform: 'none' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'none' }], 700);
        FX.twinkle(b.left + b.width / 2, b.top + b.height * 0.1, 'gold', 12, 9 * scale());
        await wait(560);
      },
      /** 막기: 카드가 방패처럼 서고, 적이 덮쳤다가 튕겨 나간다 */
      async defend(e, S) {
        const enemy = foeOf(S.before); const me = center(seat(e.player)); const b = foeBox(); const c = center(b); const k = scale(); const u = FX.unit();
        const y = Math.min(me.y - 13 * u * k, low() + 6 * u);
        const items = [...e.cards.map((card) => ({ player: e.player, card })), ...e.assists.map((h) => ({ player: h.player, card: h.card, back: true }))];
        const weak = S.events.find((x) => x.type === 'weaken');
        if (weak) S.done.add(weak);
        const cards = items.length ? await gather(items, y, 40) : [];
        if (weak) await SCENE.weaken(weak, S);
        const dx = (me.x - c.x) * 0.3; const dy = Math.max(4 * u, (y - c.y) * 0.45);
        say('lunge');
        anim($('.monster-wrap'), [{ transform: 'none' }, { transform: `translate(${-dx * 0.25}px,${-3 * u}px) scale(.94) rotate(${dx > 0 ? -5 : 5}deg)`, offset: 0.24, easing: IN }, { transform: `translate(${dx}px,${dy}px) scale(1.3) rotate(${dx > 0 ? 6 : -6}deg)`, offset: 0.46 }, { transform: `translate(${-dx * 0.35}px,${-4 * u}px) scale(.92) rotate(${dx > 0 ? -8 : 8}deg)`, offset: 0.68, easing: OUT }, { transform: 'none' }], 760);
        await wait(340);
        if (e.broken) { await broken(S, enemy, me, cards); return; }
        const p = { x: (stageBox().left + stageBox().width / 2) * 0.6 + me.x * 0.4, y: y - 5 * u * k };
        if (e.star) { // 별빛: 별이 쏟아지며 공격이 통째로 사라진다
          say('star'); FX.veil(stageBox(), '#0a1530', 0.5, 1.2, 0.2); FX.meteors(stageBox(), 16); FX.rays(p.x, p.y, 'star', 60 * k, 1.3); FX.twinkle(p.x, p.y, 'star', 30, 16 * k);
          for (let i = 0; i < 3; i++) FX.ring(p.x, p.y, 'star', (40 + i * 18) * k, { t: -i * 0.08, life: 0.9, wide: 2.2 * u });
        }
        say('block'); quake(1.3 + (ruler(enemy) ? 1 : 0), 380);
        FX.burst(p.x, p.y, 'steel', { n: 60, speed: 100, size: 0.55, life: 0.6, type: 'streak' }); FX.burst(p.x, p.y, 'gold', { n: 26, speed: 60, size: 2, life: 0.5 });
        FX.ring(p.x, p.y, 'steel', 44 * k, { flat: 0.6 }); FX.ring(p.x, p.y, 'gold', 30 * k, { flat: 0.6, t: -0.06 });
        pop('defense', p, null, 'defense', 620);
        cards.forEach((x, i) => { const s = i % 2 ? 1 : -1; once(x.node, [{ transform: pose(x.spot, 1), opacity: 1 }, { transform: pose({ x: x.spot.x, y: x.spot.y + 3 * u }, 0.94, s * 6), opacity: 1, offset: 0.2 }, { transform: pose({ x: x.spot.x + s * (6 + i * 3) * u, y: x.spot.y + 34 * u }, 0.7, s * 80), opacity: 0 }], { duration: 620, easing: 'ease-in' }); FX.burst(x.spot.x, x.spot.y, suitOf(x.card), { n: 10, speed: 40, size: 1, life: 0.7, type: 'shard', g: 120 }); });
        await wait(430);
      },
      async taunt(e, S) {
        const p = center(seat(e.player)); say('taunt'); stamp(`${icon('taunt')}도발!`, 'taunt', 900);
        FX.ring(p.x, p.y, 'red', 26); FX.ring(p.x, p.y, 'gold', 18, { t: -0.12 }); FX.burst(p.x, p.y, 'gold', { n: 24, speed: 44, size: 1.4, life: 0.6 });
        await wait(620); S.fresh();
      },
      async pass() { say('step'); await wait(260); },
      async crisis(e, S) {
        S.fresh(true); const s = stageBox();
        if (e.reason === 'counter') { // 쓰러지는 모습은 broken 에서 이미 보였다. 조용해지고 심장 소리만
          const p = center(seat(e.player)); say('fallen'); FX.veil(s, '#050204', 0.75, 2.2, 0.3); FX.burst(p.x, p.y, 'dust', { n: 20, speed: 24, size: 4, life: 1, type: 'smoke' });
          anim($$('.party span')[e.player], [{ rotate: '0deg' }, { rotate: '80deg' }], 420);
          await wait(500);
        } else { say('crisis'); quake(1.6, 700); FX.veil(s, '#7a0a05', 0.6, 1.4, 0.15); }
        anim($('.banner'), [{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380);
        await wait(700);
      },
      /** 부활: 모닥불이 되살아나며 새 손패. 다른 사람들도 한 장씩 */
      async revive(e, S) {
        root.SE_SOUND.beat(false);
        const p = center(seat(e.player)); const s = stageBox(); const k = scale(); const fire = pile(2);
        say('revive'); FX.veil(s, '#ffb35c', 0.35, 1.4, 0.3); pop('revive', center(foeBox()), p, 'revive', 900);
        FX.burst(fire.x, fire.y, 'fire', { n: 24, speed: 26, size: 2, life: 0.8, up: 12 });
        await wait(650);
        FX.beam(p.x, p.y, 'gold', 13 * k, 1.5); FX.hit('fire', p.x, p.y, 1.3 * k); FX.rays(p.x, p.y, 'gold', 50 * k, 1.5); FX.twinkle(p.x, p.y, 'gold', 30, 16 * k); quake(1.2);
        const deck = pile(0);
        for (let i = 0; i < Math.min(8, e.count); i++) { once(put('', 'cardlet', 0, 0), [{ transform: pose(deck, 0.8, 0), opacity: 0 }, { transform: pose({ x: (deck.x + p.x) / 2, y: Math.min(deck.y, p.y) }, 1.5, 200), opacity: 1, offset: 0.5 }, { transform: pose(p, 0.8, 360), opacity: 0.4 }], { duration: 420, delay: i * 70, easing: 'ease-in-out' }); at(i * 70 + 400, () => say('deal', { vol: 0.8 })); }
        await wait(1050);
        if (e.draws.length) await SCENE.draw(e, S);
        S.fresh();
      },
      async over(e, S) {
        const s = stageBox(); const u = FX.unit(); root.SE_SOUND.beat(false);
        if (e.result === 'win') {
          S.fresh(true); say('win'); FX.confetti(120, s);
          stamp('원정 성공!', 'win', 3600);
          for (let i = 0; i < 22; i++) at(i * 380, () => { FX.firework(s.left + s.width * (0.12 + 0.76 * Math.random()), s.top + s.height * (0.12 + 0.3 * Math.random())); sfx('firework', { vol: i < 9 ? 0.55 : 0.3 }); });
          for (const p of $$('.party span')) if (!p.matches('.right')) anim(p, [{ transform: 'none' }, { transform: 'translateY(-26%)' }, { transform: 'none' }], { duration: 460, iterations: 7 });
          await wait(3300);
          return;
        }
        // 지는 장면: 적이 덮치고 발톱 자국이 남으며 어두워진다
        S.fresh(true);
        const c = center(foeBox()); voice(foeOf(S.after)); say('lose', { delay: 0.5 });
        anim($('.monster-wrap'), [{ transform: 'none' }, { transform: 'scale(.92)', offset: 0.12 }, { transform: 'scale(1.55) translateY(8%)', offset: 0.24 }, { transform: 'scale(1.6) translateY(9%)' }], { duration: 3200, fill: 'forwards' });
        await wait(500);
        quake(3.4, 900); FX.veil(s, '#a5130a', 0.75, 0.7, 0.06);
        [-13, 0, 13].forEach((d, i) => { at(i * 60, () => { const n = put('<i></i>', 'gash', s.left + s.width / 2 + d * u, s.top + s.height * 0.42); once(n, [{ clipPath: 'inset(0 0 100% 0)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.07 }, { clipPath: 'inset(0 0 0 0)', opacity: 0.8, offset: 0.7 }, { clipPath: 'inset(0 0 0 0)', opacity: 0 }], { duration: 2600 }); }); });
        FX.burst(c.x, c.y, 'red', { n: 50, speed: 90, size: 2.4, life: 1 });
        FX.veil(s, '#020305', 0.86, 3.4, 0.7);
        await wait(700);
        stamp('원정 실패', 'lose', 2200);
        await wait(1900);
      },

      // 쉼터: 도착하면 모닥불이 살아나고, 떠날 때 고른 것을 받는다
      async shelter(e, S) {
        S.fresh();
        const b = foeBox(); const c = center(b); const k = scale(); const s = stageBox();
        say('shelter'); FX.veil(s, '#020406', 0.9, 1.5, 0.05);
        anim($('.monster-wrap'), [{ opacity: 0, filter: 'brightness(0)' }, { opacity: 1, filter: 'brightness(.25)', offset: 0.45 }, { opacity: 1, filter: 'none' }], 1300);
        at(520, () => { FX.burst(c.x, b.top + b.height * 0.62, 'fire', { n: 60, speed: 44, size: 3, life: 1.1, up: 24, drag: 2 }); FX.ring(c.x, b.bottom, 'gold', 60 * k, { flat: 0.25, life: 0.9 }); FX.rays(c.x, b.top + b.height * 0.6, 'gold', 60 * k, 1.6); });
        title('쉼터', '잠깐 쉬어 가기', 'camping', 1500);
        await wait(1350);
      },
      async rest(e, S) {
        const deck = pile(0); const fire = pile(2); const from = center(foeBox());
        const tokens = Object.keys(e.picks).filter((i) => e.picks[i] === 'token').map(Number);
        if (tokens.length) { // 저마다 불씨를 모닥불 토큰으로
          tokens.forEach((i, n) => { const p = center(seat(i)); pop('revive', { x: p.x, y: p.y - 9 * FX.unit() }, fire, 'revive', 700 + n * 60); });
          at(600, () => { say('ready'); FX.burst(fire.x, fire.y, 'fire', { n: 40, speed: 34, size: 2, life: 0.9, up: 14 }); FX.ring(fire.x, fire.y, 'gold', 16); });
          await wait(760);
        }
        if (e.gifts.length) {
          say('star', { vol: 0.8 });
          e.gifts.forEach((g, n) => { const to = center(seat(g.player)); const node = cardNode(g.card, cardW() * 0.8, { back: true, luck: true }); flip(node, 330 + n * 90); once(node, [{ transform: pose(from, 0.1, -120), opacity: 0 }, { transform: pose({ x: (from.x + to.x) / 2, y: from.y - 4 * FX.unit() }, 1, 0), opacity: 1, offset: 0.24 }, { transform: pose({ x: (from.x + to.x) / 2, y: from.y - 4 * FX.unit() }, 1, 0), opacity: 1, offset: 0.78 }, { transform: pose(to, 0.25, 40), opacity: 0.7 }], { duration: 1500, delay: n * 90, easing: 'ease-in-out' }); at(1480 + n * 90, () => { FX.twinkle(to.x, to.y, 'star', 14, 6); say('deal'); }); });
          await wait(1500 + e.gifts.length * 90);
        }
        if (e.draws.length) await SCENE.draw(e, S);
        else FX.burst(deck.x, deck.y, 'gold', { n: 8, speed: 16, size: 1, life: 0.4 });
        await wait(160);
      },

      // 직업의 능력
      async hex(e, S) {
        const p = center(seat(e.player)); const b = foeBox(); const c = center(b); const k = scale(); const old = foeOf(S.before).suit;
        say('hex'); FX.burst(p.x, p.y, 'dark', { n: 20, speed: 30, size: 2, life: 0.6 });
        for (let t = 0; t < 420; t += 26) at(t, () => { const q = t / 420; FX.trail(e.suit, p.x + (c.x - p.x) * q, p.y + (c.y - p.y) * q - Math.sin(q * Math.PI) * 14 * FX.unit()); });
        await wait(440);
        say(`hit-${e.suit}`, { vol: 0.6 }); FX.burst(c.x, c.y, old, { n: 30, speed: 60, size: 2.6, life: 0.7 }); FX.hit(e.suit, c.x, c.y, 0.8 * k, b); hurt(0.7);
        await wait(420); S.fresh();
      },
      async brew(e) { const p = center(seat(e.player)); say('brew'); pop('alchemist', { x: p.x, y: p.y - 9 * FX.unit() }, null, '', 760); FX.burst(p.x, p.y - 9 * FX.unit(), 'heal', { n: 24, speed: 20, size: 1.6, life: 0.9, up: 10 }); await wait(620); },
      async gamble(e) { const p = center(seat(e.player)); say('gamble'); pop('gambler', { x: p.x, y: p.y - 10 * FX.unit() }, null, 'roll', 1000); at(750, () => { say('shuffle', { vol: 0.8 }); FX.confetti(20, { left: p.x - 60, width: 120, top: p.y - 12 * FX.unit() }); FX.ring(p.x, p.y, 'gold', 22); }); await wait(1050); },
      async scout(e) { const p = center(seat(e.player)); say('scout'); pop('scout', { x: p.x, y: p.y - 9 * FX.unit() }, pile(0), '', 700); await wait(520); },
      async arrange() { const d = pile(0); say('shuffle', { vol: 0.7 }); FX.burst(d.x, d.y, 'gold', { n: 14, speed: 24, size: 1.2, life: 0.5 }); await wait(280); },
      async give(e) {
        const [from, to] = [center(seat(e.player)), center(seat(e.to))]; say('give');
        once(put('', 'cardlet big', 0, 0), [{ transform: pose(from, 0.8), opacity: 0 }, { transform: pose({ x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 14 * FX.unit() }, 1.6, 200), opacity: 1, offset: 0.5 }, { transform: pose(to, 0.8, 360), opacity: 0.6 }], { duration: 520, easing: 'ease-in-out' });
        await wait(500); FX.burst(to.x, to.y, 'gold', { n: 22, speed: 34, size: 1.4, life: 0.6 }); FX.ring(to.x, to.y, 'gold', 16);
        await wait(150);
      },
      async team(e) {
        say('team'); const s = stageBox(); FX.veil(s, '#04070c', 0.5, 1.4, 0.2); stamp(`${icon('team')}합체 ${e.block ? '방어' : '공격'}!`, 'join', 1300);
        $$('.plates li').map((n) => center(n.getBoundingClientRect())).forEach((p, i) => at(i * 90, () => { FX.ring(p.x, p.y, 'gold', 15); FX.burst(p.x, p.y, 'gold', { n: 12, speed: 30, size: 1.2, life: 0.5 }); }));
        await wait(200);
      },
    };

    // ---------- 돌리기 ----------
    function begin() {
      stop();
      R = { skip: false, dead: false, wake: new Set(), anims: [] };
      return R;
    }
    function tidy(run) { run.anims.forEach((a) => { try { a.cancel(); } catch { /* 이미 끝남 */ } }); run.anims = []; }

    async function run(job) {
      const me = begin();
      const limit = setTimeout(() => skip(), 15000); // 화면이 가려져 느려져도 게임이 멈추지 않게
      let drawn = 0;
      const bad = ['crisis', 'over'].includes(job.after.phase);
      /** 행동한 뒤의 전장을 그린다. 위기나 끝은 그 장면(final)이 되기 전에는 안내 문구로 미리 알리지 않는다 */
      const fresh = (final) => {
        if (drawn > (final && bad ? 1 : 0)) return;
        drawn = final || !bad ? 2 : 1; tidy(me); job.redraw();
        if (drawn === 1 && $('.banner')) { el.dataset.phase = 'play'; $('.banner').textContent = job.events.some((e) => e.type === 'counter') ? '반격이 온다!' : `${job.after.players[job.after.turn].name}의 차례`; }
      };
      const S = { ...job, cards: [], done: new Set(), fresh };
      if (job.events.some((e) => e.type === 'steal')) { // 훔치는 순간까지 푯말은 원래 글로
        const draw = job.redraw;
        job.redraw = () => { draw(); const p = $('.sign p'); if (p && !S.took) { S.sign = p.textContent; p.textContent = CONFIG.pranks.list[foeOf(job.after).prank].text; } };
      }
      el.classList.add('acting');
      for (const n of $$('.offer, .shout')) n.remove();
      try {
        for (const e of job.events) if (SCENE[e.type] && !S.done.has(e)) await SCENE[e.type](e, S);
      } catch (err) { if (!me.dead) root.console.error(err); }
      clearTimeout(limit);
      if (me.dead) return;
      dropCards(S); if (me.skip) clearFly();
      tidy(me); R = null; tail = me;
      el.classList.remove('acting');
      job.done();
    }
    async function intro(state) {
      root.SE_ART.preload(state.enemies);
      const me = begin(); say('start');
      const wrap = $('.monster-wrap');
      try { anim(wrap, [{ opacity: 0 }, { opacity: 0 }], { duration: 700 }); await wait(700); await enter(foeOf(state)); const c = center(seat(state.turn)); FX.ring(c.x, c.y, 'gold', 17); FX.burst(c.x, c.y, 'gold', { n: 20, speed: 34, size: 1.3, life: 0.6 }); say('turn'); } catch (err) { if (!me.dead) root.console.error(err); }
      if (!me.dead) { tidy(me); R = null; }
    }
    function skip() { if (!R || R.skip) return; R.skip = true; FX.clear(); [...R.wake].forEach((f) => f()); }
    function stop() {
      if (tail) { tail.dead = true; tail = null; }
      if (!R) return;
      const me = R; me.dead = true; [...me.wake].forEach((f) => f()); tidy(me); R = null;
      clearFly(); FX.clear(); el.classList.remove('acting');
    }
    el.addEventListener('click', (ev) => { if (!ev.target.closest('button')) skip(); });

    /** 평소에 떠다니는 입자와 위기의 심장 소리. 전장을 그릴 때마다 부른다 */
    function settle(state, paused) {
      const enemy = foeOf(state); const quiet = paused || state.phase === 'over'; const resting = state.phase === 'rest';
      root.SE_SOUND.beat(!quiet && state.phase === 'crisis');
      if (quiet) { FX.ambient(null); return; }
      const img = $('.monster'); const set = () => { if (img.isConnected) FX.ambient({ suit: resting ? 'fire' : enemy.suit, boss: !resting && ruler(enemy), box: foeBox(), rate: resting ? 22 : ruler(enemy) ? 16 : strongOne(enemy) ? 11 : 7 }); };
      if (img.complete) set(); else img.addEventListener('load', set, { once: true });
    }

    return { run, intro, stop, skip, settle, busy: () => !!R };
  }

  // ---------- 그 밖의 연출 ----------
  /** 합체의 하나, 둘, 셋 */
  function count(n) {
    sfx(`count-${n}`);
    const s = document.getElementById('stage').getBoundingClientRect(); const c = center(s);
    FX.ring(c.x, c.y, 'gold', 34 + n * 14, { life: 0.8, wide: 3 * FX.unit() }); FX.burst(c.x, c.y, 'gold', { n: 20 * n, speed: 60 + n * 20, size: 1.6, life: 0.7 }); FX.shake(document.getElementById('stage'), 0.7 * n, 300);
  }
  /** 손패에서 없어진 카드가 날아가는 모습. how: 'play' 위로 / 'steal' 옆으로 / 'drop' 아래로. ghosts: 원래 자리에 놓을 카드 복사본 */
  function leave(ghosts, how) {
    if (FX.calm) return;
    ghosts.forEach(({ node, rect }, i) => {
      node.className += ' ghost'; Object.assign(node.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` }); node.removeAttribute('data-card'); node.disabled = true;
      fly().append(node);
      const to = { play: `translateY(${-rect.bottom - 40}px) scale(.8) rotate(${(i % 2 ? 1 : -1) * 14}deg)`, steal: `translate(${innerWidth - rect.left + 60}px, -40px) rotate(60deg)`, drop: 'translateY(50vh) rotate(24deg) scale(.7)' }[how];
      once(node, [{ transform: 'none', opacity: 1 }, { transform: how === 'steal' ? 'translate(-10px,-14px) rotate(-10deg)' : 'translateY(14px) scale(1.06)', opacity: 1, offset: 0.25 }, { transform: to, opacity: how === 'drop' ? 0 : 1 }], { duration: how === 'steal' ? 700 : 430, delay: i * 45, easing: 'ease-in' });
      const c = center(rect); FX.burst(c.x, c.y, how === 'steal' ? 'dust' : 'gold', { n: 14, speed: 30, size: 1.2, life: 0.5, type: how === 'steal' ? 'smoke' : 'glow' });
    });
  }

  root.SE_SHOW = { create, count, leave };
})(globalThis);
