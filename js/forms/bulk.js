/* 축의금·조의금 명부 일괄 입력 */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const EXAMPLE = '김민수 10만 대학 동기\n이수진 50,000 회사\n박지훈 30만';

  function previewHtml(rows) {
    const ok = rows.filter(r => !r.error);
    if (!rows.length) return '';
    const total = ok.reduce((s, r) => s + r.amount, 0);
    return `
      <div class="preview">
        ${rows.map(r => r.error
          ? `<div class="preview-row err"><span>${r.line}번째 줄: ${MJ.esc(r.raw)}</span><span>${MJ.esc(r.error)}</span></div>`
          : `<div class="preview-row"><span>${MJ.esc(r.name)} ${r.memo ? `<small>${MJ.esc(r.memo)}</small>` : ''}</span><strong>${MJ.formatWon(r.amount)}</strong></div>`).join('')}
      </div>
      <p class="hint">${ok.length}명 · 합계 ${MJ.formatWon(total)}${rows.length > ok.length ? ` · 오류 ${rows.length - ok.length}줄은 저장하지 않아요` : ''}</p>`;
  }

  function openBulk() {
    MJ.ui.openSheet({
      title: '명부 일괄 입력',
      body: `
        <p class="lead">결혼식·장례식 뒤에 받은 축의금(조의금) 명부를 한 번에 옮겨 적어요. 한 줄에 한 명씩 <strong>이름 금액 메모</strong> 순서로 적어 주세요.</p>
        <div class="info">📷 명부 사진이 있다면 사진 속 글자를 복사해 붙여 넣으세요. 아이폰은 사진에서 글자를 길게 누르면(라이브 텍스트), 갤럭시는 갤러리의 '텍스트 추출'로 복사할 수 있어요.</div>
        <div class="field mt-16"><span class="label">행사</span>${MJ.ui.chips('eventType', MJ.EVENT_TYPES, 'wedding')}</div>
        <div class="field row2">
          <div><label class="label" for="b-date">날짜</label><input class="input" type="date" id="b-date" value="${MJ.today()}"></div>
          <div><label class="label" for="b-rel">기본 관계</label>
            <select class="select" id="b-rel">${MJ.RELATIONS.map(r => `<option value="${r.key}"${r.key === 'acquaintance' ? ' selected' : ''}>${r.label}</option>`).join('')}</select>
          </div>
        </div>
        <div class="field">
          <label class="label" for="b-text">명부</label>
          <textarea class="textarea" id="b-text" placeholder="${MJ.esc(EXAMPLE)}"></textarea>
          <div class="hint">금액은 10만, 100000, 100,000 모두 괜찮아요. 숫자만 적으면(예: 10) 만 원 단위로 볼게요.</div>
        </div>
        <div data-role="preview" aria-live="polite"></div>
        <button type="button" class="btn btn-block mt-16" data-action="save" disabled>명부를 입력해 주세요</button>`,
      onMount(sheet) {
        const text = sheet.querySelector('#b-text');
        const preview = sheet.querySelector('[data-role="preview"]');
        const save = sheet.querySelector('[data-action="save"]');
        let rows = [];

        MJ.ui.bindChoices(sheet);
        text.addEventListener('input', () => {
          rows = MJ.parser.parseBulk(text.value);
          preview.innerHTML = previewHtml(rows);
          const n = rows.filter(r => !r.error).length;
          save.disabled = n === 0;
          save.textContent = n ? `${n}명 저장하기` : '명부를 입력해 주세요';
        });

        MJ.ui.onAction(sheet, {
          save() {
            const date = sheet.querySelector('#b-date').value;
            if (!MJ.isValidYMD(date)) { MJ.ui.toast('날짜를 확인해 주세요'); return; }
            const eventType = MJ.ui.choice(sheet, 'eventType');
            const relation = sheet.querySelector('#b-rel').value;
            const list = rows.filter(r => !r.error).map(r => ({
              direction: 'receive', person: r.name, amount: r.amount, memo: r.memo,
              eventType, relation, date, attended: true,
            }));
            if (!list.length) return;
            MJ.store.addMany(list);
            MJ.ui.closeSheet();
            MJ.ui.toast(`${list.length}명의 기록을 저장했어요`);
          },
        });
      },
    });
  }

  MJ.forms = MJ.forms || {};
  MJ.forms.openBulk = openBulk;
})(window);
