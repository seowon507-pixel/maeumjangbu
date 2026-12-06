/* 경조사 기록 추가·수정 시트 */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const QUICK = [30000, 50000, 70000, 100000, 150000, 200000, 300000, 500000];

  function historyText(name) {
    if (!name) return '';
    const got = MJ.store.lastReceivedFrom(name);
    const gave = MJ.store.lastGivenTo(name);
    const parts = [];
    if (got) parts.push(`${MJ.ago(got.date)} 받은 돈 ${MJ.formatWon(got.amount)}`);
    if (gave) parts.push(`${MJ.ago(gave.date)} 낸 돈 ${MJ.formatWon(gave.amount)}`);
    return parts.length ? '📌 ' + parts.join(' · ') : '';
  }

  /**
   * @param {object} init  id가 있으면 그 기록을 수정합니다. 나머지 값은 미리 채울 내용입니다.
   *                       candidates: [{name, role}] 붙여넣기로 찾은 이름 후보
   */
  function openEntry(init = {}) {
    const existing = init.id ? MJ.store.get(init.id) : null;
    const e = {
      direction: 'give', relation: 'friend', eventType: 'wedding', date: MJ.today(),
      amount: null, attended: true, place: '', memo: '', person: '',
      ...(existing || {}), ...init,
    };
    const candidates = init.candidates || [];
    const ui = MJ.ui;

    const body = `
      <form class="entry-form" novalidate>
        ${ui.seg('direction', [{ key: 'give', label: '내가 낸 돈' }, { key: 'receive', label: '내가 받은 돈' }], e.direction, 'dir')}
        <div class="field">
          <label class="label" for="f-person" data-role="personLabel"></label>
          <input class="input" id="f-person" name="person" list="f-names" autocomplete="off" maxlength="40" placeholder="이름" value="${MJ.esc(e.person)}">
          <datalist id="f-names">${MJ.store.names().map(n => `<option value="${MJ.esc(n)}">`).join('')}</datalist>
          ${candidates.length ? `<div class="chips mt-8">${candidates.map(c =>
            `<button type="button" class="chip" data-cand="${MJ.esc(c.name)}">${MJ.esc(c.name)}<span class="chip-sub">${MJ.esc(c.role)}</span></button>`).join('')}</div>` : ''}
          <div class="hint" data-role="history"></div>
        </div>
        <div class="field"><span class="label">관계</span>${ui.chips('relation', MJ.RELATIONS, e.relation)}</div>
        <div class="field"><span class="label">행사</span>${ui.chips('eventType', MJ.EVENT_TYPES, e.eventType)}</div>
        <div class="field row2">
          <div><label class="label" for="f-date">날짜</label><input class="input" id="f-date" name="date" type="date" value="${MJ.esc(e.date)}" required></div>
          <div><span class="label">참석</span>${ui.seg('attended', [{ key: 'yes', label: '참석' }, { key: 'no', label: '불참' }], e.attended ? 'yes' : 'no')}</div>
        </div>
        <div class="field">
          <label class="label" for="f-amount">금액</label>
          <input class="input amount-input" id="f-amount" name="amount" inputmode="numeric" autocomplete="off" placeholder="아직 모르면 비워 두세요" value="${e.amount ?? ''}">
          <div class="amount-read" data-role="amountRead"></div>
          <div class="chips mt-8">
            ${QUICK.map(v => `<button type="button" class="chip" data-amount="${v}">${MJ.shortWon(v)}</button>`).join('')}
            <button type="button" class="chip" data-role="suggest">🧮 추천 금액</button>
          </div>
          <div class="hint" data-role="suggestHint"></div>
        </div>
        <div class="field"><label class="label" for="f-place">장소</label><input class="input" id="f-place" name="place" maxlength="80" placeholder="예: 라온웨딩홀 3층" value="${MJ.esc(e.place)}"></div>
        <div class="field"><label class="label" for="f-memo">메모</label><input class="input" id="f-memo" name="memo" maxlength="300" placeholder="예: 부친상, 대학 동기, 오후 1시" value="${MJ.esc(e.memo)}"></div>
        <div class="btn-row">
          ${existing ? '<button type="button" class="btn btn-danger" data-role="delete">삭제</button>' : ''}
          <button type="submit" class="btn">${existing ? '수정 완료' : '저장'}</button>
        </div>
      </form>`;

    MJ.ui.openSheet({
      title: existing ? '기록 수정' : '경조사 기록',
      body,
      onMount(sheet) {
        const form = sheet.querySelector('form');
        const f = form.elements;
        const $ = sel => sheet.querySelector(sel);
        let relationTouched = Boolean(existing || init.relation);

        const refreshAmount = ui.bindAmountInput(f.amount, $('[data-role="amountRead"]'));

        const syncDirection = () => {
          const give = ui.choice(form, 'direction') === 'give';
          $('[data-role="personLabel"]').textContent = give ? '누구의 경조사인가요?' : '누가 보냈나요?';
          $('[data-role="suggest"]').hidden = !give;
          if (!give) $('[data-role="suggestHint"]').textContent = '';
        };

        const syncPerson = () => {
          const name = f.person.value.trim();
          $('[data-role="history"]').textContent = historyText(name);
          const p = name && MJ.store.person(name);
          if (p && !relationTouched) ui.setChoice(form, 'relation', p.relation);
        };

        ui.bindChoices(form, name => {
          if (name === 'relation') relationTouched = true;
          if (name === 'direction') syncDirection();
        });

        f.person.addEventListener('input', syncPerson);
        sheet.querySelectorAll('[data-cand]').forEach(b => b.addEventListener('click', () => {
          f.person.value = b.dataset.cand;
          syncPerson();
        }));
        sheet.querySelectorAll('[data-amount]').forEach(b => b.addEventListener('click', () => {
          f.amount.value = b.dataset.amount;
          refreshAmount();
        }));

        $('[data-role="suggest"]').addEventListener('click', () => {
          const r = MJ.calc.recommend({
            eventType: ui.choice(form, 'eventType'),
            relation: ui.choice(form, 'relation'),
            attend: ui.choice(form, 'attended') === 'yes',
            venue: /호텔/.test(f.place.value) ? 'hotel' : 'general',
            person: f.person.value,
          });
          f.amount.value = r.amount;
          refreshAmount();
          const why = r.reasons.find(x => x.includes('받았어요')) || r.reasons[0];
          $('[data-role="suggestHint"]').textContent = `추천 금액 ${MJ.formatWon(r.amount)}을 넣었어요. ${why}`;
        });

        const del = $('[data-role="delete"]');
        if (del) ui.armButton(del, '한 번 더 누르면 삭제', () => {
          MJ.store.remove(existing.id);
          ui.closeSheet();
          ui.toast('기록을 삭제했어요');
        });

        form.addEventListener('submit', ev => {
          ev.preventDefault();
          const person = f.person.value.trim();
          if (!person) { ui.toast('이름을 입력해 주세요'); f.person.focus(); return; }
          if (!MJ.isValidYMD(f.date.value)) { ui.toast('날짜를 확인해 주세요'); f.date.focus(); return; }
          MJ.store.upsert({
            id: existing ? existing.id : undefined,
            direction: ui.choice(form, 'direction'),
            person,
            relation: ui.choice(form, 'relation'),
            eventType: ui.choice(form, 'eventType'),
            date: f.date.value,
            amount: MJ.parseWon(f.amount.value),
            attended: ui.choice(form, 'attended') === 'yes',
            place: f.place.value,
            memo: f.memo.value,
          });
          ui.closeSheet();
          ui.toast(existing ? '수정했어요' : '저장했어요');
        });

        syncDirection();
        syncPerson();
      },
    });
  }

  MJ.forms = MJ.forms || {};
  MJ.forms.openEntry = openEntry;
})(window);
