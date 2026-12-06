/* 장부: 모든 기록을 달별로 모아 보기 */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const st = { dir: 'all', type: 'all', q: '' };

  function filtered() {
    const q = st.q.trim().toLowerCase();
    return MJ.store.all().filter(e =>
      (st.dir === 'all' || e.direction === st.dir) &&
      (st.type === 'all' || e.eventType === st.type) &&
      (!q || [e.person, e.place, e.memo, MJ.relationLabel(e.relation), MJ.typeOf(e.eventType).label]
        .join(' ').toLowerCase().includes(q)));
  }

  function sums(list) {
    const s = { give: 0, recv: 0 };
    list.forEach(e => { if (e.direction === 'give') s.give += e.amount || 0; else s.recv += e.amount || 0; });
    return s;
  }

  function listHtml() {
    if (!MJ.store.all().length) {
      return `<div class="card mt-16">${MJ.ui.empty('📒', '아직 기록이 없어요', '오른쪽 아래 + 버튼으로 첫 기록을 남겨 보세요.')}</div>`;
    }
    const list = filtered();
    if (!list.length) {
      return `<div class="card mt-16">${MJ.ui.empty('🔍', '조건에 맞는 기록이 없어요', '검색어나 필터를 바꿔 보세요.')}</div>`;
    }
    const groups = new Map();
    list.forEach(e => {
      const key = e.date.slice(0, 7);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    });
    const total = sums(list);
    let html = `<p class="hint mt-12">${list.length}건 · 낸 돈 ${MJ.formatWon(total.give)} · 받은 돈 ${MJ.formatWon(total.recv)}</p>`;
    for (const [ym, items] of groups) {
      const [y, m] = ym.split('-');
      const s = sums(items);
      const sub = [s.give ? `낸 돈 ${MJ.formatWon(s.give)}` : '', s.recv ? `받은 돈 ${MJ.formatWon(s.recv)}` : ''].filter(Boolean).join(' · ');
      html += `
        <div class="group-head"><span>${y}년 ${Number(m)}월</span><span>${sub}</span></div>
        <div class="list">${items.map(e => MJ.ui.entryItem(e, { noYear: true })).join('')}</div>`;
    }
    return html;
  }

  function render(view) {
    view.innerHTML = `
      <div class="page">
        ${MJ.ui.seg('dir', [{ key: 'all', label: '전체' }, { key: 'give', label: '낸 돈' }, { key: 'receive', label: '받은 돈' }], st.dir, 'dir')}
        <input class="input search" type="search" placeholder="이름·장소·메모 검색" aria-label="기록 검색" value="${MJ.esc(st.q)}">
        <div class="mt-12">${MJ.ui.chips('type', [{ key: 'all', label: '전체' }, ...MJ.EVENT_TYPES], st.type, 'scroll')}</div>
        <div data-role="list">${listHtml()}</div>
      </div>`;
    const page = view.firstElementChild;
    const listEl = page.querySelector('[data-role="list"]');
    MJ.ui.bindChoices(page, (name, value) => { st[name] = value; listEl.innerHTML = listHtml(); });
    page.querySelector('.search').addEventListener('input', e => { st.q = e.target.value; listEl.innerHTML = listHtml(); });
    MJ.ui.bindEntryClicks(page);
  }

  MJ.views = MJ.views || {};
  MJ.views.ledger = { title: '경조사 장부', render };
})(window);
