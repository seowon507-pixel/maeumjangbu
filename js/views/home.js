/* 홈: 올해 요약, 다가오는 경조사, 금액 미입력, 최근 기록 */
(function (g) {
  'use strict';
  const MJ = g.MJ;

  const QUICK = `
    <div class="quick">
      <button type="button" class="quick-btn" data-action="paste"><span class="quick-ico" aria-hidden="true">📩</span>문자·알림<br>붙여넣기</button>
      <button type="button" class="quick-btn" data-action="bulk"><span class="quick-ico" aria-hidden="true">📝</span>명부<br>일괄 입력</button>
      <button type="button" class="quick-btn" data-action="bank"><span class="quick-ico" aria-hidden="true">🏦</span>거래내역<br>가져오기</button>
      <button type="button" class="quick-btn" data-action="calc"><span class="quick-ico" aria-hidden="true">🧮</span>얼마<br>낼까?</button>
    </div>`;

  const section = (title, inner, link = '') => `
    <section class="section">
      <div class="section-head"><h2 class="section-title">${title}</h2>${link}</div>
      ${inner}
    </section>`;

  function balanceText(b) {
    if (b === 0) return '지금까지 주고받은 금액이 같아요.';
    return b > 0 ? `지금까지 받은 돈이 <strong>${MJ.formatWon(b)}</strong> 더 많아요.` : `지금까지 낸 돈이 <strong>${MJ.formatWon(-b)}</strong> 더 많아요.`;
  }

  function upcomingSide(e) {
    const d = MJ.dday(e.date);
    const badge = `<span class="badge ${d === 'D-DAY' ? 'today' : 'dday'}">${d}</span>`;
    if (e.amount === null && e.direction === 'give') {
      return badge + `<button type="button" class="btn btn-sm btn-ghost" data-action="howmuch" data-id="${MJ.esc(e.id)}">얼마 낼까?</button>`;
    }
    return badge + `<span class="amount ${e.direction === 'give' ? 'give' : 'recv'}">${MJ.formatWon(e.amount)}</span>`;
  }

  // 안드로이드 앱에서만: 알림에서 찾은 내역, 알림 자동 확인 안내
  function inboxCard() {
    const n = MJ.native ? MJ.native.pendingCount() : 0;
    if (n) {
      return `<button type="button" class="card inbox-card" data-action="inbox"><span class="item-ico" aria-hidden="true">🔔</span>` +
        `<span><strong>확인할 입금·송금 ${n}건</strong><span>알림에서 찾은 내역을 경조사비로 저장해 보세요</span></span><span class="badge">${n}</span></button>`;
    }
    if (MJ.native && !MJ.native.isEnabled() && !MJ.native.promoHidden()) {
      return `<button type="button" class="card inbox-card" data-action="detect"><span class="item-ico" aria-hidden="true">🔔</span>` +
        `<span><strong>입금·송금 알림 자동 확인</strong><span>카카오페이·은행 알림에서 경조사비를 찾아 드려요</span></span></button>`;
    }
    return '';
  }

  function welcome() {
    return `
      <div class="page">
        <section class="card welcome">
          <h2>마음장부에 오신 걸 환영해요</h2>
          <p>주고받은 경조사비를 적어 두고, 얼마 낼지 고민될 때 추천을 받아 보세요.</p>
          <ul>
            <li>청첩장·부고 문자를 붙여 넣으면 일정이 자동으로 만들어져요</li>
            <li>관계·참석 여부·예전에 받은 금액을 따져 적정 금액을 알려 드려요</li>
            <li>입금·송금 알림이나 은행 거래내역에서 경조사비만 골라 담을 수 있어요</li>
            <li>결혼식 축의금 명부를 한 번에 옮겨 적을 수 있어요</li>
          </ul>
          <button type="button" class="btn btn-block" data-action="add">첫 기록 추가하기</button>
          <button type="button" class="btn btn-ghost btn-block mt-8" data-action="sample">예시 데이터로 둘러보기</button>
        </section>
        ${inboxCard()}
        ${QUICK}
      </div>`;
  }

  function dashboard() {
    const year = new Date().getFullYear();
    const s = MJ.store.stats(year);
    const t = MJ.today();
    const upcoming = MJ.store.upcoming().slice(0, 5);
    const pending = MJ.store.needsAmount().slice(0, 5);
    const recent = MJ.store.all().filter(e => e.amount !== null && e.date <= t).slice(0, 5);

    return `
      <div class="page">
        <section class="card">
          <p class="summary-year">${year}년 경조사비</p>
          <div class="summary-grid">
            <div class="stat give"><div class="stat-label">낸 돈</div><div class="stat-value">${MJ.formatWon(s.giveY)}</div><div class="stat-sub">${s.giveCountY}건</div></div>
            <div class="stat recv"><div class="stat-label">받은 돈</div><div class="stat-value">${MJ.formatWon(s.recvY)}</div><div class="stat-sub">${s.recvCountY}건</div></div>
          </div>
          <p class="summary-foot">${balanceText(s.balance)}</p>
        </section>
        ${inboxCard()}
        ${QUICK}
        ${section('다가오는 경조사', upcoming.length
          ? `<div class="list">${upcoming.map(e => MJ.ui.entryItem(e, { side: upcomingSide(e) })).join('')}</div>`
          : `<div class="card">${MJ.ui.empty('🗓️', '예정된 경조사가 없어요', '청첩장이나 부고를 받으면 붙여 넣어 일정으로 만들어 보세요.')}</div>`)}
        ${pending.length ? section('금액을 적어 주세요', `<div class="list">${pending.map(e => MJ.ui.entryItem(e, {
          side: `<button type="button" class="btn btn-sm" data-action="fill" data-id="${MJ.esc(e.id)}">금액 입력</button>`,
        })).join('')}</div>`) : ''}
        ${recent.length ? section('최근 기록', `<div class="list">${recent.map(e => MJ.ui.entryItem(e)).join('')}</div>`,
          '<button type="button" class="section-link" data-action="ledger">전체 보기</button>') : ''}
      </div>`;
  }

  function render(view) {
    view.innerHTML = MJ.store.all().length ? dashboard() : welcome();
    const page = view.firstElementChild;
    MJ.ui.bindEntryClicks(page);
    MJ.ui.onAction(page, {
      paste: () => MJ.forms.openPaste(),
      bulk: () => MJ.forms.openBulk(),
      bank: () => MJ.forms.openBankImport(),
      inbox: () => MJ.native && MJ.native.openInbox(),
      detect: () => MJ.native && MJ.native.openConsent(),
      calc: () => MJ.go('calc'),
      add: () => MJ.forms.openEntry(),
      ledger: () => MJ.go('ledger'),
      sample: () => { MJ.store.addMany(MJ.store.sampleData()); MJ.ui.toast('예시 데이터 12건을 넣었어요'); },
      howmuch: el => MJ.go('calc', { id: el.dataset.id }),
      fill: el => MJ.forms.openEntry({ id: el.dataset.id }),
    });
  }

  MJ.views = MJ.views || {};
  MJ.views.home = { title: '마음장부', render };
})(window);
