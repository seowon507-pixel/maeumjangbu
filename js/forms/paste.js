/* 문자·알림 붙여넣기: 청첩장·부고는 일정으로, 입금·송금 알림은 경조사비 기록으로 */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const EXAMPLE = '예)\n[결혼합니다]\n신랑 김민수 · 신부 이지은\n2027년 3월 13일 토요일 오후 12시 30분\n하늘정원 컨벤션 3층 그랜드홀\n\n또는 입금·송금 알림\n홍길동님이 50,000원을 보냈어요.';

  function resultHtml(r, moneyCount) {
    const t = MJ.typeOf(r.eventType);
    const none = '<span class="muted">찾지 못했어요</span>';
    return `
      <dl class="kv info mt-16">
        <dt>행사</dt><dd>${t.icon} ${MJ.esc(t.label)}</dd>
        <dt>날짜</dt><dd>${r.date ? `${MJ.formatDate(r.date)} <span class="badge">${MJ.dday(r.date)}</span>` : none}</dd>
        <dt>장소</dt><dd>${r.place ? MJ.esc(r.place) : none}</dd>
        <dt>이름</dt><dd>${r.candidates.length ? r.candidates.map(c => `${MJ.esc(c.name)}<span class="chip-sub">${MJ.esc(c.role)}</span>`).join(', ') : none}</dd>
        ${r.memo ? `<dt>메모</dt><dd>${MJ.esc(r.memo)}</dd>` : ''}
      </dl>
      <p class="hint">${r.found ? '틀린 부분은 다음 화면에서 고칠 수 있어요.' : '자동으로 찾은 내용이 없어요. 직접 입력해 주세요.'}</p>
      <button type="button" class="btn btn-block mt-12" data-action="use">${r.found ? '이 내용으로 일정 만들기' : '직접 입력하기'}</button>
      ${moneyCount ? `<button type="button" class="btn btn-ghost btn-block mt-8" data-action="money">입금·송금 내역 ${moneyCount}건 확인하기</button>` : ''}`;
  }

  function openPaste(initialText) {
    let parsed = null;
    let money = [];
    MJ.ui.openSheet({
      title: '문자·알림 붙여넣기',
      body: `
        <p class="lead">카톡으로 받은 청첩장·부고 문자는 일정으로, 은행·카카오페이·토스의 입금·송금 알림은 경조사비 기록으로 바꿔 드려요. 여러 건을 한꺼번에 붙여 넣어도 돼요.</p>
        <label class="label" for="p-text">받은 문자</label>
        <textarea class="textarea" id="p-text" placeholder="${MJ.esc(EXAMPLE)}"></textarea>
        <div class="btn-row tight">
          <button type="button" class="btn btn-ghost" data-action="clip">📋 붙여넣기</button>
          <button type="button" class="btn" data-action="parse">분석하기</button>
        </div>
        <div data-role="result" aria-live="polite"></div>`,
      onMount(sheet) {
        const text = sheet.querySelector('#p-text');
        const out = sheet.querySelector('[data-role="result"]');

        const reviewMoney = () => MJ.forms.openReview(money, { title: '문자에서 찾은 내역' });

        const analyze = () => {
          const src = text.value;
          if (!src.trim()) { MJ.ui.toast('문자 내용을 붙여 넣어 주세요'); text.focus(); return; }
          parsed = MJ.parser.parseInvitation(src);
          money = MJ.money.parseMany(src);
          const invitation = parsed.eventType !== 'other' && Boolean(parsed.date || parsed.place);
          if (money.length && !invitation) { reviewMoney(); return; }
          out.innerHTML = resultHtml(parsed, money.length);
        };

        MJ.ui.onAction(sheet, {
          async clip() {
            try {
              const v = MJ.native ? MJ.native.readClipboard() : await navigator.clipboard.readText();
              if (!v) { MJ.ui.toast('클립보드가 비어 있어요'); return; }
              text.value = v;
              analyze();
            } catch (err) {
              MJ.ui.toast('입력칸을 길게 눌러 직접 붙여 넣어 주세요');
              text.focus();
            }
          },
          parse: analyze,
          money: reviewMoney,
          use() {
            const r = parsed;
            if (!r) return;
            MJ.forms.openEntry({
              direction: 'give',
              eventType: r.eventType,
              date: r.date || MJ.today(),
              place: r.place,
              memo: r.memo,
              person: r.candidates[0] ? r.candidates[0].name : '',
              candidates: r.candidates,
              amount: null,
            });
          },
        });

        if (initialText) { text.value = String(initialText); analyze(); }
      },
    });
  }

  MJ.forms = MJ.forms || {};
  MJ.forms.openPaste = openPaste;
})(window);
