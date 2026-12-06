/* 얼마 낼까?: 축의금·조의금 추천 화면 */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const MEAL_TYPES = ['wedding', 'dol', 'feast'];
  const st = { eventType: 'wedding', relation: 'friend', attend: true, venue: 'general', companions: 0, person: '', id: null };

  /** #calc?id=기록ID 또는 #calc?name=이름 으로 들어오면 값을 미리 채웁니다 */
  function applyParams(params) {
    st.id = null;
    if (params.id) {
      const e = MJ.store.get(params.id);
      if (e) {
        Object.assign(st, {
          id: e.id, eventType: e.eventType, relation: e.relation, attend: e.attended, person: e.person,
          venue: /호텔/.test(e.place) ? 'hotel' : 'general', companions: 0,
        });
      }
    } else if (params.name) {
      const p = MJ.store.person(params.name);
      st.person = params.name;
      if (p) st.relation = p.relation;
    }
  }

  function historyHtml(r) {
    const lines = [];
    if (r.received) lines.push(`📥 ${MJ.formatDate(r.received.date)} ${MJ.typeOf(r.received.eventType).label} 때 <strong>${MJ.formatWon(r.received.amount)}</strong>을 받았어요`);
    if (r.given) lines.push(`📤 ${MJ.formatDate(r.given.date)} ${MJ.typeOf(r.given.eventType).label} 때 <strong>${MJ.formatWon(r.given.amount)}</strong>을 냈어요`);
    return lines.length ? `<div class="info recv mt-16">${lines.join('<br>')}</div>` : '';
  }

  function resultHtml(r) {
    const env = r.envelope;
    return `
      <h2 class="section-title">이 금액을 추천하는 이유</h2>
      ${historyHtml(r)}
      <ul class="reasons">${r.reasons.map(x => `<li>${MJ.esc(x)}</li>`).join('')}</ul>
      <div class="envelope">
        <div class="envelope-card" aria-hidden="true">${env.word}</div>
        <div class="envelope-text"><strong>봉투 앞면: ${env.word} (${env.read})</strong>${MJ.esc(env.alt)} 뒷면 왼쪽 아래에는 내 이름을 적어요.</div>
      </div>
      <ul class="reasons tips">${r.tips.map(x => `<li>${MJ.esc(x)}</li>`).join('')}</ul>
      <button type="button" class="btn btn-block mt-16" data-action="record">${st.id ? '이 금액을 일정에 적기' : '이 금액으로 기록하기'}</button>`;
  }

  function render(view, params = {}) {
    applyParams(params);
    view.innerHTML = `
      <div class="page">
        <section class="card peek" aria-live="polite">
          <div><div class="result-label">추천 금액</div><div class="peek-amount" data-role="peekAmount"></div></div>
          <div class="peek-range" data-role="peekRange"></div>
        </section>
        <section class="card">
          <div class="field">
            <label class="label" for="c-person">상대 이름 <span class="muted">(선택)</span></label>
            <input class="input" id="c-person" list="c-names" autocomplete="off" maxlength="40" placeholder="이름을 넣으면 예전에 받은 금액도 따져요" value="${MJ.esc(st.person)}">
            <datalist id="c-names">${MJ.store.names().map(n => `<option value="${MJ.esc(n)}">`).join('')}</datalist>
          </div>
          <div class="field"><span class="label">행사</span>${MJ.ui.chips('eventType', MJ.EVENT_TYPES, st.eventType)}</div>
          <div class="field"><span class="label">관계</span>${MJ.ui.chips('relation', MJ.RELATIONS, st.relation)}</div>
          <div class="field row2">
            <div><span class="label">참석 여부</span>${MJ.ui.seg('attend', [{ key: 'yes', label: '참석' }, { key: 'no', label: '불참' }], st.attend ? 'yes' : 'no')}</div>
            <div data-role="venue"><span class="label">예식장</span>${MJ.ui.seg('venue', [{ key: 'general', label: '일반' }, { key: 'hotel', label: '호텔' }], st.venue)}</div>
          </div>
          <div class="field" data-role="comp">
            <span class="label">함께 가는 사람</span>
            <div class="stepper">
              <button type="button" data-action="minus" aria-label="한 명 줄이기">−</button>
              <output aria-live="polite">${st.companions}명</output>
              <button type="button" data-action="plus" aria-label="한 명 늘리기">+</button>
            </div>
            <div class="hint">나 말고 함께 식사하는 배우자·아이 수</div>
          </div>
        </section>
        <section class="card details mt-16" data-role="result"></section>
      </div>`;

    const page = view.firstElementChild;
    const $ = sel => page.querySelector(sel);
    let last = null;

    const update = () => {
      const funeral = st.eventType === 'funeral';
      const [yes, no] = page.querySelectorAll('[data-name="attend"] [data-value]');
      yes.textContent = funeral ? '조문' : '참석';
      no.textContent = funeral ? '송금만' : '불참';
      $('[data-role="venue"]').hidden = st.eventType !== 'wedding';
      const showComp = st.attend && MEAL_TYPES.includes(st.eventType);
      $('[data-role="comp"]').hidden = !showComp;
      $('output').textContent = `${st.companions}명`;
      last = MJ.calc.recommend({ ...st, companions: showComp ? st.companions : 0 });
      $('[data-role="peekAmount"]').textContent = MJ.formatWon(last.amount);
      $('[data-role="peekRange"]').innerHTML = `${MJ.formatWon(last.low)} ~ ${MJ.formatWon(last.high)}<br>사이면 무난해요`;
      $('[data-role="result"]').innerHTML = resultHtml(last);
    };

    MJ.ui.bindChoices(page, (name, value) => {
      if (name === 'attend') st.attend = value === 'yes';
      else st[name] = value;
      update();
    });

    $('#c-person').addEventListener('input', e => {
      st.person = e.target.value.trim();
      const p = st.person && MJ.store.person(st.person);
      if (p) { st.relation = p.relation; MJ.ui.setChoice(page, 'relation', p.relation); }
      update();
    });

    MJ.ui.onAction(page, {
      minus() { st.companions = Math.max(0, st.companions - 1); update(); },
      plus() { st.companions = Math.min(10, st.companions + 1); update(); },
      record() {
        const common = { relation: st.relation, eventType: st.eventType, attended: st.attend, amount: last.amount };
        if (st.id && MJ.store.get(st.id)) MJ.forms.openEntry({ id: st.id, ...common });
        else MJ.forms.openEntry({ direction: 'give', person: st.person, ...common });
      },
    });

    update();
  }

  MJ.views = MJ.views || {};
  MJ.views.calc = { title: '얼마 낼까?', render };
})(window);
