/* 별빛 원정대 - 첫 화면과 화면 전환. 버튼(data-do)을 지금 역할에 맞는 명령으로 이어 준다 */
(function (root) {
  const CONFIG = root.SE_CONFIG;
  const U = root.SE_UI;
  const { $, esc } = U;
  const TAB_KEY = 'starlight/tab'; // 이 탭이 하던 역할 (새로고침하면 바로 이어감)
  let role = null; // null | SE_LOCAL | SE_HOST | SE_PLAYER

  // ---------- 화면 틀 ----------
  function screen(html) {
    $('game').hidden = true;
    $('setup').hidden = false;
    $('setup').innerHTML = html;
  }
  /** what: 'both' 한 기기 / 'stage' 큰 화면 / 'hand' 손패 */
  function game(what) {
    if ($('game').hidden) scrollTo(0, 0);
    $('setup').hidden = true;
    $('game').hidden = false;
    $('game').className = `game ${what === 'both' ? what : `only-${what}`}`;
    $('stage').hidden = what === 'hand';
    $('hand').hidden = what === 'stage';
  }
  const busy = (text) => screen(`<div class="setup-form waiting-room"><h1>별빛 원정대</h1><p>${text}</p></div>`);

  let noticeTimer = 0;
  function notice(text, keep) {
    const el = $('notice');
    clearTimeout(noticeTimer);
    el.textContent = text;
    el.hidden = !text;
    if (text && !keep) noticeTimer = setTimeout(() => { el.hidden = true; }, 5000);
  }

  const label = (n) => (Number(n) === 1 ? '솔로' : `${n}명`);
  const countField = (count) => `<fieldset class="count" aria-label="인원">
      ${Object.keys(CONFIG.players).map((n) => `<label><input type="radio" name="count" value="${n}" ${Number(n) === count ? 'checked' : ''}><span>${label(n)}</span></label>`).join('')}
    </fieldset>`;

  function setRole(next, tab) {
    role = next;
    try { if (tab) sessionStorage.setItem(TAB_KEY, tab); else sessionStorage.removeItem(TAB_KEY); } catch { /* 저장 불가 환경 */ }
  }

  function home() {
    setRole(null);
    U.closeDialog();
    const host = root.SE_HOST.saved();
    const player = root.SE_PLAYER.saved();
    screen(`
      <div class="setup-form">
        <h1>별빛 원정대</h1>
        ${host ? `<button type="button" class="main two" data-do="host-resume">원정 이어하기<small>큰 화면, 방 ${host.room}</small></button>` : ''}
        ${player ? `<button type="button" class="main two" data-do="player-resume">내 손패로 돌아가기<small>방 ${esc(player.room)}, ${esc(player.name)}</small></button>` : ''}
        <button type="button" class="${host || player ? 'side' : 'main'} two" data-do="host-new">큰 화면<small>적과 전장을 보여 주는 기기</small></button>
        <button type="button" class="${host || player ? 'side' : 'main'} two" data-do="player-new">내 손패<small>방 번호로 참가하는 기기</small></button>
        <div class="links"><button type="button" class="link" data-do="local-new">한 기기로 하기</button><button type="button" class="link" data-do="rules">규칙</button></div>
      </div>`);
  }

  function hostForm() {
    screen(`
      <form class="setup-form" data-form="host">
        <h1>별빛 원정대</h1>
        ${countField(CONFIG.defaultPlayers)}
        <button type="submit" class="main">방 만들기</button>
        <button type="button" class="link" data-do="home">처음으로</button>
      </form>`);
  }

  // 연결이 필요한 일: 실패하면 이유를 알리고 첫 화면으로
  function online(nextRole, tab, work) {
    setRole(nextRole, tab);
    Promise.resolve().then(work).catch((e) => {
      if (e.code === 'setup') {
        home();
        U.openDialog(`<h2>연결 설정을 확인해 주세요</h2><p>${esc(e.message)}</p><p>순서는 <a href="https://github.com/bibongai26-cyber/starlight#readme" target="_blank" rel="noopener">README</a>에 있어요.</p>${U.closeButton()}`);
        return;
      }
      if ($('setup').querySelector('.waiting-room')) home();
      notice(e.message || '연결하지 못했어요.');
    });
  }

  // ---------- 입력 ----------
  const COMMAND = {
    home,
    close: U.closeDialog,
    rules: U.showRules,
    'local-new': () => { setRole(root.SE_LOCAL); root.SE_LOCAL.setup(); },
    'local-resume': () => root.SE_LOCAL.resume(),
    'host-new': hostForm,
    'host-resume': () => online(root.SE_HOST, 'host', () => root.SE_HOST.resume()),
    'player-new': () => root.SE_PLAYER.form(''),
    'player-resume': () => online(root.SE_PLAYER, 'player', () => root.SE_PLAYER.resume()),
  };

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b || $('hand').contains(b) && b.dataset.do !== 'menu') return; // 손패 안의 버튼은 handctl.js 가 처리
    const d = b.dataset;
    if (d.kick !== undefined) root.SE_HOST.kick(Number(d.kick));
    else if (d.claim !== undefined) root.SE_PLAYER.claim(Number(d.claim));
    else if (d.do) { const f = (role && role.command[d.do]) || COMMAND[d.do]; if (f) f(); }
  });
  document.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const kind = f.dataset.form;
    if (kind === 'local') root.SE_LOCAL.submit(f);
    else if (kind === 'host') { const n = Number(f.elements.count.value); online(root.SE_HOST, 'host', () => root.SE_HOST.create(n)); }
    else if (kind === 'join') { const [code, name] = [f.elements.room.value.trim(), f.elements.name.value.trim()]; if (name) online(root.SE_PLAYER, 'player', () => root.SE_PLAYER.join(code, name)); }
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.name !== 'count') return;
    $('setup').querySelectorAll('.names input').forEach((el, i) => { el.hidden = i >= Number(ev.target.value); });
  });
  // 결과 창은 Esc로 닫지 않음 (닫으면 할 수 있는 일이 없음)
  $('dialog').addEventListener('cancel', (ev) => { if (role && role.isOver()) ev.preventDefault(); });

  root.SE_MAIN = { screen, game, busy, notice, home, countField };

  // ---------- 시작 ----------
  function boot() {
    let tab = null;
    try { tab = sessionStorage.getItem(TAB_KEY); } catch { /* 저장 불가 환경 */ }
    const code = new URLSearchParams(location.search).get('room');
    if (tab === 'host' && root.SE_HOST.saved()) { COMMAND['host-resume'](); return; }
    const mine = root.SE_PLAYER.saved();
    if (mine && (tab === 'player' || mine.room === code)) { COMMAND['player-resume'](); return; } // 새로고침하거나 QR을 다시 찍은 경우
    if (code) { root.SE_PLAYER.form(code); return; }
    home();
  }
  boot();
})(globalThis);
