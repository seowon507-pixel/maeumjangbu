/* 문자·알림·거래내역에서 찾은 입금·송금 내역을 골라 경조사비로 저장합니다 */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const MAX_ROWS = 500;

  const needsName = r => !r.name.trim() || r.name.includes('*');

  function rowHtml(r, i) {
    const c = r.c;
    const thisYear = c.date.startsWith(String(new Date().getFullYear()));
    const when = MJ.formatDate(c.date, { noYear: thisYear }) + (c.time ? ` ${c.time}` : '');
    const meta = [when, MJ.money.describe(c)].filter(Boolean).join(' · ');
    const give = r.direction === 'give';
    return `
      <div class="rv-row${r.checked ? '' : ' is-off'}" data-i="${i}">
        <button type="button" class="rv-check" role="checkbox" aria-checked="${r.checked}" aria-label="${MJ.esc(MJ.formatWon(c.amount))} 선택">${CHECK}</button>
        <div class="rv-main">
          <input class="rv-name${r.checked && needsName(r) ? ' is-warn' : ''}" value="${MJ.esc(r.name)}" maxlength="40" autocomplete="off"
            placeholder="${give ? '누구에게 냈나요?' : '누가 보냈나요?'}" aria-label="이름">
          <div class="rv-meta">${MJ.esc(meta)}${r.dup ? ' · <b class="rv-tag">이미 기록됨</b>' : ''}</div>
        </div>
        <div class="rv-side">
          <span class="amount ${give ? 'give' : 'recv'}">${MJ.formatWon(c.amount)}</span>
          <button type="button" class="rv-dir ${give ? 'give' : 'recv'}" data-flip aria-label="받은 돈과 낸 돈 바꾸기">${give ? '낸 돈' : '받은 돈'} ⇄</button>
        </div>
      </div>`;
  }

  /**
   * list: MJ.money.parse 결과 배열
   * opts: { title, lead, filter(경조사비 같은 것만 보기), eventType, keepOpen, onSaved(ids), onDismiss(ids) }
   */
  function openReview(list, opts = {}) {
    const keys = new Set();
    const relOf = new Map();
    for (const e of MJ.store.all()) {
      keys.add(`${e.direction}|${e.amount}|${e.date}|${e.person}`);
      keys.add(`${e.direction}|${e.amount}|${e.date}|`);
      if (!relOf.has(e.person)) relOf.set(e.person, e.relation);
    }
    let rows = list.map(c => {
      const name = c.person || '';
      const dup = keys.has(`${c.direction}|${c.amount}|${c.date}|${name}`);
      return { c, name, direction: c.direction, dup, checked: Boolean(c.likely && !dup) };
    });
    let filter = opts.filter ? 'likely' : 'all';

    const likelyCount = () => rows.filter(r => r.c.likely).length;
    const filterSeg = () => MJ.ui.seg('filter', [
      { key: 'likely', label: `경조사비 같은 것 ${likelyCount()}` },
      { key: 'all', label: `전체 ${rows.length}` },
    ], filter);

    MJ.ui.openSheet({
      title: opts.title || '찾은 내역 확인',
      body: `
        <p class="lead">${MJ.esc(opts.lead || '경조사비만 골라 저장하세요. 이름은 눌러서 고칠 수 있고, 받은 돈·낸 돈은 오른쪽 버튼으로 바꿀 수 있어요.')}</p>
        <div data-role="filter">${opts.filter ? filterSeg() : ''}</div>
        <div class="field mt-16"><span class="label">어떤 경조사였나요?</span>${MJ.ui.chips('eventType', MJ.EVENT_TYPES, opts.eventType || 'wedding')}</div>
        <div class="field">
          <label class="label" for="rv-rel">관계</label>
          <select class="select" id="rv-rel">${MJ.RELATIONS.map(r => `<option value="${r.key}"${r.key === 'acquaintance' ? ' selected' : ''}>${r.label}</option>`).join('')}</select>
          <div class="hint">이미 기록에 있는 사람은 예전에 고른 관계를 그대로 써요.</div>
        </div>
        <div class="rv-tools">
          <span data-role="count" class="muted"></span>
          <span><button type="button" class="section-link" data-action="all">모두 선택</button><button type="button" class="section-link" data-action="none">모두 해제</button></span>
        </div>
        <div class="rv-list" data-role="list"></div>
        <button type="button" class="btn btn-block mt-16" data-action="save"></button>
        ${opts.onDismiss ? '<button type="button" class="btn btn-ghost btn-block mt-8" data-role="dismiss">선택 안 한 내역 지우기</button>' : ''}`,
      onMount(sheet) {
        const listEl = sheet.querySelector('[data-role="list"]');
        const saveBtn = sheet.querySelector('[data-action="save"]');
        const countEl = sheet.querySelector('[data-role="count"]');
        const visible = () => rows.map((r, i) => [r, i]).filter(([r]) => filter === 'all' || r.c.likely);

        function updateButtons() {
          const n = rows.filter(r => r.checked).length;
          saveBtn.disabled = n === 0;
          saveBtn.textContent = n ? `${n}건 저장하기` : '저장할 내역을 골라 주세요';
          const shown = visible().length;
          countEl.textContent = `${shown}건${shown > MAX_ROWS ? ` 중 ${MAX_ROWS}건 표시` : ''}`;
        }

        function render() {
          const vis = visible();
          listEl.innerHTML = vis.length
            ? vis.slice(0, MAX_ROWS).map(([r, i]) => rowHtml(r, i)).join('')
            : `<div class="empty">${filter === 'likely' ? '경조사비 같은 내역이 없어요. \'전체\'를 눌러 모두 보세요.' : '남은 내역이 없어요.'}</div>`;
          if (opts.filter) sheet.querySelector('[data-role="filter"]').innerHTML = filterSeg();
          updateButtons();
        }

        const rowOf = el => { const row = el.closest('.rv-row'); return row ? [row, rows[+row.dataset.i]] : [null, null]; };

        listEl.addEventListener('click', e => {
          const check = e.target.closest('.rv-check');
          const flip = e.target.closest('[data-flip]');
          if (!check && !flip) return;
          const [row, r] = rowOf(e.target);
          if (!r) return;
          if (check) r.checked = !r.checked;
          if (flip) r.direction = r.direction === 'give' ? 'receive' : 'give';
          row.outerHTML = rowHtml(r, +row.dataset.i);
          updateButtons();
        });
        listEl.addEventListener('input', e => {
          if (!e.target.classList.contains('rv-name')) return;
          const [, r] = rowOf(e.target);
          if (!r) return;
          r.name = e.target.value;
          if (!needsName(r)) e.target.classList.remove('is-warn');
        });

        MJ.ui.bindChoices(sheet, (name, value) => {
          if (name === 'filter') { filter = value; render(); }
        });

        const removeRows = ids => { const set = new Set(ids); rows = rows.filter(r => !set.has(r.c.id)); };

        MJ.ui.onAction(sheet, {
          all() { visible().forEach(([r]) => { r.checked = true; }); render(); },
          none() { visible().forEach(([r]) => { r.checked = false; }); render(); },
          save() {
            const chosen = rows.filter(r => r.checked);
            if (!chosen.length) return;
            const bad = chosen.filter(needsName);
            if (bad.length) {
              if (filter === 'likely' && bad.some(r => !r.c.likely)) filter = 'all';
              render();
              const first = listEl.querySelector('.rv-name.is-warn');
              if (first) first.focus();
              MJ.ui.toast(`이름이 비었거나 가려진(*) 내역 ${bad.length}건의 이름을 적어 주세요`);
              return;
            }
            const eventType = MJ.ui.choice(sheet, 'eventType') || 'other';
            const relation = sheet.querySelector('#rv-rel').value;
            MJ.store.addMany(chosen.map(r => {
              const person = r.name.trim();
              return {
                direction: r.direction, person, relation: relOf.get(person) || relation, eventType,
                date: r.c.date, amount: r.c.amount, attended: false, place: r.c.merchant || '', memo: MJ.money.describe(r.c),
              };
            }));
            const ids = chosen.map(r => r.c.id);
            removeRows(ids);
            if (opts.onSaved) opts.onSaved(ids);
            MJ.ui.toast(`${chosen.length}건을 저장했어요`);
            if (!rows.length || !opts.keepOpen) MJ.ui.closeSheet(); else render();
          },
        });

        const dismissBtn = sheet.querySelector('[data-role="dismiss"]');
        if (dismissBtn) {
          MJ.ui.armButton(dismissBtn, '한 번 더 누르면 지워요', () => {
            const ids = rows.filter(r => !r.checked).map(r => r.c.id);
            if (!ids.length) { MJ.ui.toast('지울 내역이 없어요'); return; }
            removeRows(ids);
            opts.onDismiss(ids);
            MJ.ui.toast(`${ids.length}건을 지웠어요`);
            if (!rows.length) MJ.ui.closeSheet(); else render();
          });
        }

        render();
      },
    });
  }

  MJ.forms = MJ.forms || {};
  MJ.forms.openReview = openReview;
})(window);
