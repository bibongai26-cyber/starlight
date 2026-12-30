/* 별빛 원정대 - 손패 조작: 카드 고르기, 능력, 버튼 → 행동(action)
 * 한 기기 모드(local.js)와 각자의 기기(player.js)가 함께 씁니다.
 *   const ctl = SE_HANDCTL.create(el, { onAction, onOffer, onJoin, onRest, onChange, onTab, online })
 *   ctl.set({ state, viewer, all, offers, needHelp, count, short, paused, waiting, fresh })  새 상태를 받아 다시 그림
 */
(function (root) {
  const CONFIG = root.SE_CONFIG;
  const E = root.SE_ENGINE;

  function create(el, opt) {
    let v = null;        // set 으로 받은 값
    let picked = [];
    let mode = null;     // 능력을 쓰는 중: null | 'mage' | 'shaman' | 'give'
    let suit = null;     // 마법사가 고른 속성

    const reset = () => { picked = []; mode = null; suit = null; };
    const cardOf = (id) => [...v.state.players[v.state.turn].hand, ...E.scouted(v.state)].find((c) => c.id === id);
    // 동료들이 보탠 카드(v.offers)는 무엇인지 몰라 계산에 넣지 않는다. 실제로 붙이는 일은 host.js 와 local.js 가 한다

    function set(next) {
      const before = v && v.state;
      const old = v;
      const kept = old && old.viewer === next.viewer ? snapshot(next.state.players[next.viewer].hand.map((c) => c.id)) : [];
      v = { offers: [], fresh: [], ...next };
      const s = v.state;
      // 상황이 바뀌면 고른 카드를 비운다. 동료가 보태기만 한 경우에는 그대로 둔다
      const same = before && before.turn === s.turn && before.phase === s.phase && before.enemyIndex === s.enemyIndex && before.stats.turns === s.stats.turns && v.viewer === s.turn;
      if (!same) reset();
      else picked = picked.filter(cardOf);
      render();
      if (old) motion(kept, old, s);
    }

    // 다시 그리기 전에, 곧 손을 떠날 카드의 자리와 모습을 남겨 둔다
    const snapshot = (hand) => [...el.querySelectorAll('.card[data-card]')].filter((n) => !hand.includes(n.dataset.card)).map((n) => {
      const node = n.cloneNode(true);
      [n, ...n.children].forEach((x, i) => { const [from, to] = [getComputedStyle(x), i ? node.children[i - 1] : node]; for (const k of ['fontSize', 'width', 'height', 'padding', 'gap']) to.style[k] = from[k]; });
      return { id: n.dataset.card, rect: n.getBoundingClientRect(), node };
    });
    /** 손을 떠난 카드는 날려 보내고, 새로 온 카드는 소리를 낸다 */
    function motion(kept, old, s) {
      if (old.state.game !== s.game || old.state.phase === 'scout' || s.phase === 'scout') return;
      const lost = kept.filter((c) => old.state.players[v.viewer].hand.some((x) => x.id === c.id));
      const stolen = s.stolen && s.stolen.player === v.viewer && s.stolen.card && lost.find((c) => c.id === s.stolen.card.id);
      const rest = lost.filter((c) => c !== stolen);
      if (rest.length) { root.SE_SHOW.leave(rest, s.show ? 'play' : 'drop'); root.SE_SOUND.play('throw', { vol: 0.9 }); }
      if (stolen) { root.SE_SHOW.leave([stolen], 'steal'); if (opt.online) { root.SE_SOUND.play('steal'); if (navigator.vibrate && root.SE_SOUND.on()) navigator.vibrate([40, 40, 40]); } }
      if (v.fresh !== old.fresh) v.fresh.slice(0, 8).forEach((_, i) => root.SE_SOUND.play('deal', { delay: 0.1 + i * 0.08 }));
    }

    function render() {
      const s = v.state;
      const mine = v.viewer === s.turn;
      const plan = mine && s.phase === 'play' && picked.length ? E.preview(s, picked, { suit }) : null;
      const defense = mine && s.phase === 'defend' ? E.defensePlan(s, picked) : null;
      const focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset : {};
      root.SE_HAND.render(el, { ...v, config: CONFIG, online: !!opt.online, picked, mode, suit, plan, defense });
      // 다시 그린 뒤에도 키보드 위치 유지
      const key = ['card', 'tab', 'do', 'next', 'taunt', 'suit'].find((k) => focus[k] !== undefined);
      if (key) { const b = el.querySelector(`button[data-${key}="${focus[key]}"]`); if (b) b.focus({ preventScroll: true }); }
      if (opt.onChange) opt.onChange(plan);
    }

    const act = (action) => { if (!v.waiting && !v.state.show) opt.onAction(action); };

    const COMMAND = {
      play: () => act({ type: 'play', cards: picked, ...(suit ? { suit } : {}) }),
      team: () => act({ type: 'team' }),
      cancel: () => act({ type: 'cancel' }),
      pass: () => act({ type: 'pass' }),
      defend: () => act({ type: 'defend', cards: picked }),
      revive: () => act({ type: 'revive' }),
      again: () => act({ type: 'again' }),
      follow: () => opt.onTab(v.state.turn),
      arrange: () => act({ type: 'arrange', order: [...picked, ...E.scouted(v.state).map((c) => c.id).filter((id) => !picked.includes(id))] }),
      ability: () => {
        const { job } = v.state.players[v.state.turn];
        if (job === 'scout') { act({ type: 'scout' }); return; }
        if (job === 'gambler') { act({ type: 'gamble' }); return; }
        if (job === 'alchemist') { act({ type: 'brew', card: picked[0] }); return; }
        const open = { mage: 'mage', shaman: 'shaman', commander: 'give' }[job];
        mode = mode ? null : open; // 다시 누르면 취소
        suit = null;
        render();
      },
    };

    function pickCard(id) {
      const s = v.state;
      if (s.show) return;
      if (s.phase === 'team') { opt.onJoin(s.team.cards[v.viewer] === id ? null : id, v.viewer); return; }
      if (v.viewer !== s.turn) { // 다른 사람 차례: 내 동료 카드를 보태거나 거두기
        opt.onOffer(v.offers.some((o) => o.id === id) ? null : id, v.viewer);
        return;
      }
      const alone = s.phase === 'play' && [id, ...picked].some((x) => !E.usable(cardOf(x))); // 동료 카드는 능력용으로 한 장만 고름
      if (picked.includes(id)) picked = picked.filter((x) => x !== id);
      else picked = alone ? [id] : [...picked, id];
      v.fresh = []; mode = null; suit = null;
      render();
    }

    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b || !v) return;
      const d = b.dataset;
      if (d.card) pickCard(d.card);
      else if (d.tab !== undefined) opt.onTab(Number(d.tab));
      else if (d.rest) { if (!v.state.show) opt.onRest(v.state.rest.picks[v.viewer] === d.rest ? null : d.rest, v.viewer); }
      else if (d.next !== undefined) act({ type: 'chooseNext', player: Number(d.next) });
      else if (d.taunt !== undefined) act({ type: 'taunt', player: Number(d.taunt) });
      else if (d.give !== undefined) act({ type: 'give', card: picked[0], player: Number(d.give) });
      else if (d.suit && mode === 'shaman') act({ type: 'hex', suit: d.suit });
      else if (d.suit) { suit = suit === d.suit ? null : d.suit; render(); }
      else if (COMMAND[d.do]) COMMAND[d.do]();
    });

    return { set, reset };
  }

  root.SE_HANDCTL = { create };
})(globalThis);
