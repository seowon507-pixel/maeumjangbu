/* 은행 거래내역 파일(엑셀·CSV) 가져오기 → 경조사비 고르기 */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const pad = n => String(n).padStart(2, '0');

  const norm = h => String(h || '').replace(/\s+/g, '').replace(/\((?:원|₩|KRW)\)/gi, '');
  const NOT_AMOUNT = /자|인|처|명|은행|계좌|기관|점$|일|시간|내용|메모/;
  const COLS = {
    date: h => /거래일시|거래일자|거래일|거래날짜|거래시각|^일자$|^날짜$|^일시$/.test(h),
    time: h => /^(거래)?시간$|^시각$/.test(h),
    in: h => /^(입금|맡기신|받은)/.test(h) && !NOT_AMOUNT.test(h.replace(/^입금|^맡기신|^받은/, '')),
    out: h => /^(출금|찾으신|지급|보낸금액)/.test(h) && !NOT_AMOUNT.test(h.replace(/^출금|^찾으신|^지급/, '')),
    amount: h => /^(거래)?금액$/.test(h),
    type: h => /^(구분|입출금|입출금구분|거래구분|입\/출금|입출구분)$/.test(h),
    strong: h => /받는|보낸|입금자|송금인|의뢰인|수취인|예금주|상대|기재내용|기록사항|통장표시|표시내용/.test(h) && !/금액|잔액/.test(h),
    weak: h => /^내용$|거래내용|적요|거래처|메모|비고/.test(h) && !/금액|잔액|구분|유형|종류/.test(h),
  };

  function findHeader(rows) {
    let best = null;
    rows.slice(0, 40).forEach((row, idx) => {
      const heads = row.map(norm);
      const find = key => heads.findIndex(COLS[key]);
      const all = key => heads.map((h, i) => (COLS[key](h) ? i : -1)).filter(i => i >= 0);
      const cols = {
        date: find('date'), time: find('time'), in: find('in'), out: find('out'),
        amount: find('amount'), type: find('type'), desc: [...all('strong'), ...all('weak')],
      };
      const money = cols.in >= 0 || cols.out >= 0 || cols.amount >= 0;
      const score = (cols.date >= 0) * 3 + money * 3 + cols.desc.length + (cols.in >= 0) + (cols.out >= 0);
      if (cols.date >= 0 && money && (!best || score > best.score)) best = { idx, cols, score };
    });
    return best;
  }

  function toNumber(v) {
    const s = String(v ?? '').replace(/[,\s원₩]/g, '');
    if (!s || s === '-') return 0;
    const n = parseFloat(s.replace(/^\((.*)\)$/, '-$1'));
    return isFinite(n) ? n : 0;
  }

  // "2026.12.07 14:23:05", "2026-12-07", "20261207", 엑셀 날짜 숫자(46363.6)
  function toDateTime(v, timeV) {
    const s = String(v ?? '').trim();
    let date = null, time = null;
    if (/^\d{5}(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.round(+s * 864e5));
      date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
      if (+s % 1) time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    } else {
      const m = s.match(/(20\d{2}|\d{2})\s*[.\-/년]?\s*(\d{1,2})\s*[.\-/월]?\s*(\d{1,2})/);
      if (m) {
        const y = m[1].length === 2 ? 2000 + +m[1] : +m[1];
        const ymd = `${y}-${pad(+m[2])}-${pad(+m[3])}`;
        if (MJ.isValidYMD(ymd)) date = ymd;
      }
      const t = s.match(/(\d{1,2}):(\d{2})/);
      if (t) time = `${pad(+t[1])}:${t[2]}`;
    }
    if (!time && timeV !== undefined) {
      const t = String(timeV).match(/(\d{1,2}):(\d{2})/);
      if (t) time = `${pad(+t[1])}:${t[2]}`;
      else if (/^0?\.\d+$/.test(String(timeV))) { const mins = Math.round(+timeV * 1440); time = `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`; }
    }
    return { date, time };
  }

  function nameFrom(texts) {
    for (const text of texts) {
      for (const t of String(text || '').replace(/[()[\]]/g, ' ').split(/[\s,·:|/]+/)) {
        const n = MJ.money.nameLike(t);
        if (n) return n;
      }
    }
    return '';
  }

  /** 표(행 목록)를 입금·출금 후보로 바꿉니다 */
  function toCandidates(rows, sourceHint) {
    const head = findHeader(rows);
    if (!head) throw new MJ.sheet.SheetError('거래내역 표의 제목 줄(거래일시·입금·출금)을 찾지 못했어요. 은행에서 받은 거래내역 파일인지 확인해 주세요.');
    const c = head.cols;
    const source = MJ.money.sourceOf(sourceHint) || '';
    const out = [];
    for (const row of rows.slice(head.idx + 1)) {
      const { date, time } = toDateTime(row[c.date], c.time >= 0 ? row[c.time] : undefined);
      if (!date) continue;
      let direction = null, amount = 0;
      const inV = c.in >= 0 ? toNumber(row[c.in]) : 0;
      const outV = c.out >= 0 ? toNumber(row[c.out]) : 0;
      if (inV > 0) { direction = 'receive'; amount = inV; }
      else if (outV > 0) { direction = 'give'; amount = outV; }
      else if (c.amount >= 0) {
        const v = toNumber(row[c.amount]);
        const type = c.type >= 0 ? String(row[c.type] || '') : '';
        if (!v) continue;
        direction = /출금|지급|보냄/.test(type) || (!/입금|받음/.test(type) && v < 0) ? 'give' : 'receive';
        amount = Math.abs(v);
      }
      if (!direction || amount < 1000) continue;
      amount = Math.round(amount);
      const descs = c.desc.map(i => row[i]).filter(Boolean);
      const person = nameFrom(descs);
      out.push({
        id: MJ.money.hash(`${date}|${time}|${direction}|${amount}|${descs.join('|')}`),
        raw: descs.join(' · ').slice(0, 200),
        direction,
        kind: direction === 'receive' ? 'deposit' : 'withdraw',
        person,
        masked: person.includes('*'),
        amount, date, time,
        source,
        merchant: null,
        likely: Boolean(person) && amount >= 10000 && amount % 10000 === 0 && amount <= 5000000
          && !descs.some(t => MJ.money.NOT_GIFT.test(String(t))),
      });
    }
    return out.sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  }

  function openBankImport() {
    MJ.ui.openSheet({
      title: '거래내역 가져오기',
      body: `
        <p class="lead">은행 앱이나 인터넷뱅킹에서 받은 거래내역 파일을 올리면, 입금·출금 목록에서 경조사비만 골라 담을 수 있어요. 결혼식처럼 송금을 한꺼번에 많이 받았을 때 편해요.</p>
        <div class="info">📁 파일은 이 기기 안에서만 읽고 어디에도 보내지 않아요.<br>엑셀(.xlsx), CSV, 은행에서 받은 표 파일을 열 수 있어요.</div>
        <input type="file" id="bk-file" accept=".xlsx,.xls,.csv,.txt,.htm,.html" hidden>
        <button type="button" class="btn btn-block mt-16" data-action="pick">거래내역 파일 고르기</button>
        <p class="hint" data-role="status" aria-live="polite"></p>
        <div class="info mt-16">💡 <strong>파일 받는 법</strong><br>은행 앱의 '거래내역 조회'에서 기간을 정한 뒤 '엑셀 저장'이나 '내보내기'를 누르세요. 앱에 없으면 인터넷뱅킹에서 받을 수 있어요.</div>`,
      onMount(sheet) {
        const input = sheet.querySelector('#bk-file');
        const status = sheet.querySelector('[data-role="status"]');
        MJ.ui.onAction(sheet, { pick: () => input.click() });
        input.addEventListener('change', async () => {
          const file = input.files && input.files[0];
          if (!file) return;
          status.textContent = '파일을 읽고 있어요…';
          try {
            const { rows } = await MJ.sheet.read(file);
            const list = toCandidates(rows, file.name);
            if (!list.length) { status.textContent = '입금·출금 내역을 찾지 못했어요.'; return; }
            MJ.forms.openReview(list, {
              title: '거래내역에서 찾은 내역',
              lead: `${list.length}건을 읽었어요. 이름과 금액을 보고 경조사비만 골라 저장하세요. 처음에는 이름이 있고 만 원 단위인 내역만 보여 드려요.`,
              filter: true,
            });
          } catch (err) {
            console.warn(err);
            status.textContent = err instanceof MJ.sheet.SheetError ? err.message : '파일을 읽지 못했어요. 다른 파일로 다시 해 주세요.';
          } finally {
            input.value = '';
          }
        });
      },
    });
  }

  MJ.bank = { toCandidates, findHeader, toDateTime };
  MJ.forms = MJ.forms || {};
  MJ.forms.openBankImport = openBankImport;
})(window);
