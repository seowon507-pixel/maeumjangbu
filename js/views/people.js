/* 사람: 사람별로 주고받은 내역 */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const st = { q: '', sort: 'recent' };

  function balanceHtml(b) {
    if (b > 0) return `<span class="balance recv">받은 돈이 ${MJ.formatWon(b)} 더 많아요</span>`;
    if (b < 0) return `<span class="balance give">낸 돈이 ${MJ.formatWon(-b)} 더 많아요</span>`;
    return '<span class="balance even">주고받은 금액이 같아요</span>';
  }

  function sorted() {
    const q = st.q.trim();
    const list = MJ.store.people().filter(p => !q || p.name.includes(q));
    if (st.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    else if (st.sort === 'received') list.sort((a, b) => b.received - a.received || b.last.localeCompare(a.last));
    else list.sort((a, b) => b.last.localeCompare(a.last));
    return list;
  }

  function personItem(p) {
    return `
      <div class="item" role="button" tabindex="0" data-person="${MJ.esc(p.name)}">
        <div class="avatar" style="background:${MJ.avatarColor(p.name)}" aria-hidden="true">${MJ.esc(p.name.slice(0, 1))}</div>
        <div class="item-main">
          <div class="item-title">${MJ.esc(p.name)}<span class="item-rel">${MJ.esc(MJ.relationLabel(p.relation))}</span></div>
          <div class="item-meta">${MJ.ago(p.last)} · ${p.count}건</div>
        </div>
        <div class="item-side">
          ${p.given ? `<span class="dir">낸 돈 <b class="amount give">${MJ.formatWon(p.given)}</b></span>` : ''}
          ${p.received ? `<span class="dir">받은 돈 <b class="amount recv">${MJ.formatWon(p.received)}</b></span>` : ''}
        </div>
      </div>`;
  }

  function openPerson(name) {
    const p = MJ.store.person(name);
    if (!p) return;
    MJ.ui.openSheet({
      title: p.name,
      body: `
        <div class="summary-grid">
          <div class="stat give"><div class="stat-label">내가 낸 돈</div><div class="stat-value">${MJ.formatWon(p.given)}</div></div>
          <div class="stat recv"><div class="stat-label">내가 받은 돈</div><div class="stat-value">${MJ.formatWon(p.received)}</div></div>
        </div>
        <p class="summary-foot">${balanceHtml(p.balance)} · ${MJ.esc(MJ.relationLabel(p.relation))}</p>
        <div class="list mt-12">${p.entries.map(e => MJ.ui.entryItem(e)).join('')}</div>
        <div class="btn-row">
          <button type="button" class="btn btn-ghost" data-action="add">기록 추가</button>
          <button type="button" class="btn" data-action="calc">얼마 낼까?</button>
        </div>`,
      onMount(sheet) {
        MJ.ui.bindEntryClicks(sheet);
        MJ.ui.onAction(sheet, {
          add: () => MJ.forms.openEntry({ person: p.name, relation: p.relation }),
          calc: () => MJ.go('calc', { name: p.name }),
        });
      },
    });
  }

  function render(view) {
    const hasPeople = MJ.store.people().length > 0;
    view.innerHTML = `
      <div class="page">
        <input class="input search" type="search" placeholder="이름 검색" aria-label="사람 검색" value="${MJ.esc(st.q)}">
        <div class="mt-12">${MJ.ui.seg('sort', [{ key: 'recent', label: '최근순' }, { key: 'name', label: '이름순' }, { key: 'received', label: '받은 금액순' }], st.sort)}</div>
        <div class="mt-16" data-role="list"></div>
      </div>`;
    const page = view.firstElementChild;
    const listEl = page.querySelector('[data-role="list"]');
    const draw = () => {
      const list = sorted();
      listEl.innerHTML = !hasPeople
        ? `<div class="card">${MJ.ui.empty('👥', '아직 사람이 없어요', '경조사를 기록하면 사람별로 주고받은 금액이 모여요.')}</div>`
        : !list.length
          ? `<div class="card">${MJ.ui.empty('🔍', '찾는 이름이 없어요', '다른 이름으로 검색해 보세요.')}</div>`
          : `<div class="list">${list.map(personItem).join('')}</div>`;
    };
    draw();
    MJ.ui.bindChoices(page, (name, value) => { st[name] = value; draw(); });
    page.querySelector('.search').addEventListener('input', e => { st.q = e.target.value; draw(); });
    page.addEventListener('click', e => {
      const item = e.target.closest('[data-person]');
      if (item) openPerson(item.dataset.person);
    });
  }

  MJ.views = MJ.views || {};
  MJ.views.people = { title: '사람별 기록', render, openPerson };
})(window);
