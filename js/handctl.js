/* 별빛 원정대 - 손패 조작: 카드 고르기, 능력, 버튼 → 행동(action)
 * 한 기기 모드(local.js)와 각자의 기기(player.js)가 함께 씁니다.
 *   const ctl = SE_HANDCTL.create(el, { onAction, onOffer, onChange, onTab, online })
 *   ctl.set({ state, viewer, all, offers, needHelp, waiting, fresh })  새 상태를 받아 다시 그림
 */
(function (root) {
  const CONFIG = root.SE_CONFIG;
  const E = root.SE_ENGINE;

  function create(el, opt) {
    let v = null;        // set 으로 받은 값
    let picked = [];
    let mode = null;     // 능력을 쓰는 중: null | 'mage' | 'shaman' | 'give'
    let suit = null;     // 마법사가 고른 속성
    let helpers = [];    // 한 기기 모드에서 대신 눌러 준 동료 카드 [{ player, card }]

    const reset = () => { picked = []; mode = null; suit = null; helpers = []; };
    const cardOf = (id) => [...v.state.players[v.state.turn].hand, ...E.scouted(v.state)].find((c) => c.id === id);
    // 온라인에서는 동료들이 자기 기기에서 보탠 카드를 쓴다
    const help = () => (opt.online ? v.offers.map((o) => ({ player: o.player, card: o.card.id })) : helpers);

    function set(next) {
      const before = v && v.state;
      v = { offers: [], fresh: [], ...next };
      const s = v.state;
      // 상황이 바뀌면 고른 카드를 비운다. 동료가 보태기만 한 경우에는 그대로 둔다
      const same = before && before.turn === s.turn && before.phase === s.phase && before.enemyIndex === s.enemyIndex && before.stats.turns === s.stats.turns && v.viewer === s.turn;
      if (!same) reset();
      else picked = picked.filter(cardOf);
      render();
    }

    function render() {
      const s = v.state;
      const mine = v.viewer === s.turn;
      const assists = help();
      const skill = picked.length && cardOf(picked[0]) && cardOf(picked[0]).kind === 'skill';
      const plan = mine && s.phase === 'play' && picked.length ? E.preview(s, picked, { suit, assists: skill ? [] : assists }) : null;
      const defense = mine && s.phase === 'defend' ? E.defensePlan(s, picked, assists) : null;
      const focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset : {};
      root.SE_HAND.render(el, { ...v, config: CONFIG, online: !!opt.online, picked, mode, suit, helpers, plan, defense });
      // 다시 그린 뒤에도 키보드 위치 유지
      const key = ['card', 'tab', 'do', 'next', 'suit', 'assist'].find((k) => focus[k] !== undefined);
      if (key) { const b = el.querySelector(`button[data-${key}="${focus[key]}"]`); if (b) b.focus({ preventScroll: true }); }
      if (opt.onChange) opt.onChange(plan);
    }

    const act = (action) => { if (!v.waiting) opt.onAction(action); };
    const withHelp = (action) => (!opt.online && helpers.length ? { ...action, assists: helpers } : action); // 온라인은 방장이 붙인다

    const COMMAND = {
      play: () => act(withHelp({ type: 'play', cards: picked, ...(suit ? { suit } : {}) })),
      pass: () => act({ type: 'pass' }),
      defend: () => act(withHelp({ type: 'defend', cards: picked })),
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
      if (v.viewer !== s.turn) { // 다른 사람 차례: 내 동료 카드를 보태거나 거두기
        opt.onOffer(v.offers.some((o) => o.card.id === id) ? null : id, v.viewer);
        return;
      }
      const alone = s.phase === 'play' && [id, ...picked].some((x) => !E.usable(cardOf(x))); // 동료 카드는 능력용으로 한 장만 고름
      if (picked.includes(id)) picked = picked.filter((x) => x !== id);
      else picked = alone ? [id] : [...picked, id];
      if (s.phase === 'play' && (!picked.length || cardOf(picked[0]).kind === 'skill')) helpers = [];
      v.fresh = []; mode = null; suit = null;
      render();
    }

    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b || !v) return;
      const d = b.dataset;
      if (d.card) pickCard(d.card);
      else if (d.tab !== undefined) opt.onTab(Number(d.tab));
      else if (d.next !== undefined) act({ type: 'chooseNext', player: Number(d.next) });
      else if (d.give !== undefined) act({ type: 'give', card: picked[0], player: Number(d.give) });
      else if (d.assist) {
        const player = Number(d.player);
        if (opt.online) { opt.onOffer(b.getAttribute('aria-pressed') === 'true' ? null : d.assist, player); return; } // 테스트 플레이
        const on = helpers.some((h) => h.card === d.assist);
        helpers = helpers.filter((h) => h.player !== player); // 한 사람이 한 장씩
        if (!on) helpers.push({ player, card: d.assist });
        render();
      } else if (d.suit && mode === 'shaman') act({ type: 'hex', suit: d.suit });
      else if (d.suit) { suit = suit === d.suit ? null : d.suit; render(); }
      else if (COMMAND[d.do]) COMMAND[d.do]();
    });

    return { set, reset };
  }

  root.SE_HANDCTL = { create };
})(globalThis);
