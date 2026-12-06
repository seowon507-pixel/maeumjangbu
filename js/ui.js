/* 공용 화면 부품: 시트(모달), 토스트, 칩, 목록 항목 */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const ui = {};
  const CLOSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  let closeTimer = null;
  let lastFocus = null;

  // ---------- 시트 ----------
  ui.openSheet = function ({ title, body, onMount }) {
    const root = document.getElementById('sheetRoot');
    clearTimeout(closeTimer);
    if (!root.classList.contains('is-open')) lastFocus = document.activeElement;
    root.innerHTML = `
      <div class="sheet-backdrop" data-close></div>
      <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
        <div class="sheet-grip" aria-hidden="true"></div>
        <header class="sheet-head">
          <h2 id="sheetTitle">${MJ.esc(title)}</h2>
          <button class="icon-btn" type="button" data-close aria-label="닫기">${CLOSE_ICON}</button>
        </header>
        <div class="sheet-body">${body}</div>
      </section>`;
    document.body.classList.add('no-scroll');
    root.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', () => ui.closeSheet()));
    const sheet = root.querySelector('.sheet');
    void root.offsetHeight; // 애니메이션 시작점 확보
    root.classList.add('is-open');
    sheet.querySelector('[data-close].icon-btn').focus({ preventScroll: true });
    if (onMount) onMount(sheet);
    return sheet;
  };

  ui.closeSheet = function () {
    const root = document.getElementById('sheetRoot');
    if (!root.classList.contains('is-open')) return;
    root.classList.remove('is-open');
    document.body.classList.remove('no-scroll');
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => { root.innerHTML = ''; }, 260);
    if (lastFocus && lastFocus.isConnected && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  };

  // ---------- 토스트 ----------
  let toastTimer = null;
  ui.toast = function (msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2400);
  };

  // ---------- 선택 칩 · 세그먼트 ----------
  ui.chips = function (name, options, selected, extraClass = '') {
    return `<div class="chips ${extraClass}" role="radiogroup" data-name="${name}">${options.map(o => {
      const on = o.key === selected;
      return `<button type="button" class="chip${on ? ' is-on' : ''}" role="radio" aria-checked="${on}" data-value="${MJ.esc(o.key)}">` +
        `${o.icon ? `<span aria-hidden="true">${o.icon}</span>` : ''}${MJ.esc(o.label)}</button>`;
    }).join('')}</div>`;
  };

  ui.seg = function (name, options, selected, extraClass = '') {
    return `<div class="seg ${extraClass}" role="radiogroup" data-name="${name}">${options.map(o => {
      const on = o.key === selected;
      return `<button type="button" role="radio" class="${on ? 'is-on' : ''}" aria-checked="${on}" data-value="${MJ.esc(o.key)}">${MJ.esc(o.label)}</button>`;
    }).join('')}</div>`;
  };

  /** 칩·세그먼트 클릭 처리. onChange(이름, 값) */
  ui.bindChoices = function (root, onChange) {
    root.addEventListener('click', e => {
      const btn = e.target.closest('.chips[data-name] [data-value], .seg[data-name] [data-value]');
      if (!btn || !root.contains(btn)) return;
      const group = btn.parentElement;
      ui.setChoice(root, group.dataset.name, btn.dataset.value);
      if (onChange) onChange(group.dataset.name, btn.dataset.value);
    });
  };

  ui.choice = (root, name) => {
    const on = root.querySelector(`[data-name="${name}"] .is-on`);
    return on ? on.dataset.value : null;
  };

  ui.setChoice = (root, name, value) => {
    root.querySelectorAll(`[data-name="${name}"] [data-value]`).forEach(b => {
      const on = b.dataset.value === value;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', on);
    });
  };

  // ---------- 이벤트 위임 ----------
  /** data-action="이름" 요소 클릭을 handlers[이름]으로 연결 */
  ui.onAction = function (root, handlers) {
    root.addEventListener('click', e => {
      const el = e.target.closest('[data-action]');
      if (!el || !root.contains(el) || !handlers[el.dataset.action]) return;
      e.preventDefault();
      handlers[el.dataset.action](el, e);
    });
  };

  /** 목록의 기록 항목을 누르면 수정 시트를 엽니다 */
  ui.bindEntryClicks = function (root) {
    root.addEventListener('click', e => {
      if (e.target.closest('[data-action]')) return;
      const item = e.target.closest('[data-entry]');
      if (item && root.contains(item)) MJ.forms.openEntry({ id: item.dataset.entry });
    });
  };

  // role="button"인 div도 키보드(Enter·Space)로 누를 수 있게
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { ui.closeSheet(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"]:not(button)')) {
      e.preventDefault();
      e.target.click();
    }
  });

  // ---------- 목록 항목 ----------
  ui.entryItem = function (e, opts = {}) {
    const t = MJ.typeOf(e.eventType);
    const cls = e.amount === null ? 'none' : e.direction === 'give' ? 'give' : 'recv';
    const meta = [MJ.formatDate(e.date, { noYear: opts.noYear }), t.label, e.memo || e.place].filter(Boolean).join(' · ');
    const side = opts.side ||
      `<span class="amount ${cls}">${e.amount === null ? '금액 미정' : MJ.formatWon(e.amount)}</span>` +
      `<span class="dir">${e.direction === 'give' ? '낸 돈' : '받은 돈'}</span>`;
    return `
      <div class="item" role="button" tabindex="0" data-entry="${MJ.esc(e.id)}">
        <div class="item-ico" style="background:${t.color}1f" aria-hidden="true">${t.icon}</div>
        <div class="item-main">
          <div class="item-title">${MJ.esc(e.person || '(이름 없음)')}<span class="item-rel">${MJ.esc(MJ.relationLabel(e.relation))}</span></div>
          <div class="item-meta">${MJ.esc(meta)}</div>
        </div>
        <div class="item-side">${side}</div>
      </div>`;
  };

  ui.empty = (icon, title, text, extra = '') =>
    `<div class="empty"><div class="empty-ico" aria-hidden="true">${icon}</div><h3>${MJ.esc(title)}</h3><p>${MJ.esc(text)}</p>${extra}</div>`;

  /** 한 번 더 눌러야 실행되는 위험 버튼(삭제 등) */
  ui.armButton = function (btn, armedText, onConfirm) {
    const original = btn.textContent;
    btn.addEventListener('click', () => {
      if (btn.classList.contains('is-armed')) { onConfirm(); return; }
      btn.classList.add('is-armed');
      btn.textContent = armedText;
      setTimeout(() => {
        if (btn.isConnected) { btn.classList.remove('is-armed'); btn.textContent = original; }
      }, 3500);
    });
  };

  /** 금액 입력칸: 쉼표를 넣고 아래에 "10만 원"처럼 읽어 줍니다 */
  ui.bindAmountInput = function (input, readEl) {
    const update = () => {
      const v = MJ.parseWon(input.value);
      input.value = v === null ? '' : v.toLocaleString('ko-KR');
      readEl.textContent = v === null ? '' : MJ.formatWon(v);
    };
    input.addEventListener('input', update);
    update();
    return update;
  };

  MJ.ui = ui;
})(window);
