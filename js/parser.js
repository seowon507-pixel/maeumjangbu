/* 청첩장·부고 문자와 축의금 명부 글자를 읽어 기록으로 바꿉니다 */
(function (g) {
  'use strict';
  const MJ = g.MJ;

  // ---------- 행사 종류 ----------
  const TYPE_WORDS = [
    ['funeral', ['부고', '별세', '소천', '영면', '타계', '장례식장', '발인', '빈소', '조문', '상주', '故', '부친상', '모친상', '조의']],
    ['wedding', ['결혼', '청첩', '신랑', '신부', '예식', '웨딩', '혼례', '화촉', '혼주']],
    ['dol', ['돌잔치', '첫돌', '첫 돌', '돌 잔치']],
    ['feast', ['칠순', '팔순', '구순', '회갑', '환갑', '고희', '산수연', '수연']],
    ['opening', ['개업', '오픈', '개원', '집들이', '입주']],
  ];

  function detectType(text) {
    let best = 'other', bestScore = 0;
    for (const [key, words] of TYPE_WORDS) {
      const score = words.filter(w => text.includes(w)).length;
      if (score > bestScore) { best = key; bestScore = score; }
    }
    return best;
  }

  // ---------- 날짜 · 시간 ----------
  function validDate(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return MJ.isValidYMD(s) ? s : null;
  }

  // 연도가 없으면 올해로 보되, 한 달 넘게 지난 날짜면 내년으로 봅니다.
  function inferYear(m, d, now) {
    let s = validDate(now.getFullYear(), m, d);
    if (s && MJ.daysBetween(s, MJ.toYMD(now)) > 30) s = validDate(now.getFullYear() + 1, m, d);
    return s;
  }

  function findDate(text, now) {
    let m = text.match(/(20\d{2})\s*(?:년|[.\-/])\s*(\d{1,2})\s*(?:월|[.\-/])\s*(\d{1,2})/);
    if (m) { const s = validDate(+m[1], +m[2], +m[3]); if (s) return s; }
    m = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
    if (m) { const s = inferYear(+m[1], +m[2], now); if (s) return s; }
    m = text.match(/(?:^|[^\d.])(\d{1,2})[./](\d{1,2})\s*\(\s*[월화수목금토일]/m);
    if (m) { const s = inferYear(+m[1], +m[2], now); if (s) return s; }
    return null;
  }

  function findTime(text) {
    let m = text.match(/(오전|오후|낮|저녁|밤)\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분|\s*반)?/);
    if (m) return m[0].replace(/\s+/g, ' ').trim();
    m = text.match(/(?:^|[^\d])([01]?\d|2[0-3]):([0-5]\d)(?!\d)/);
    return m ? `${m[1]}:${m[2]}` : '';
  }

  // ---------- 장소 ----------
  const PLACE_LABEL = /^[^\p{L}\p{N}]*(?:장소|예식장|식장|빈소|위치|장례식장)\s*(?:[:：|]|\s)\s*(.+)$/u;
  const VENUE_WORD = /웨딩|컨벤션|호텔|예식장|아트홀|채플|성당|교회|하우스|가든|장례식장|병원|추모관|빈소|타워|센터|홀/;
  const NOT_PLACE = /신랑|신부|부고|별세|계좌|입금|은행|전화|연락|https?:/;
  const cleanLine = s => s.replace(/https?:\/\/\S+/g, '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/[\s|]+$/, '').trim();

  function findPlace(lines) {
    for (const line of lines) {
      const m = line.match(PLACE_LABEL);
      if (m) { const v = cleanLine(m[1]); if (v.length >= 2) return v.slice(0, 40); }
    }
    for (const line of lines) {
      if (NOT_PLACE.test(line) || !VENUE_WORD.test(line)) continue;
      const v = cleanLine(line);
      if (v.length >= 2 && v.length <= 60) return v.slice(0, 40);
    }
    return '';
  }

  // ---------- 이름 ----------
  const TITLES = '(?:사원|주임|대리|과장|차장|부장|팀장|실장|본부장|이사|상무|전무|대표|원장|책임|선임|수석|매니저|프로|선생님|교수님)';
  const BAD_NAME = /측|계좌|마음|축하|결혼|장례|발인|혼주|아버|어머|입니다|합니다|드립|예식|부고|별세|상주|신랑|신부|빈소|은행|아들|자녀|장남|장녀|차남|차녀|본인|모친|부친|며느리|사위|우리|저희|여러분|이번|이제|드디어|함께|서로|사랑|오늘|모두|정식|조촐|소중/;
  // 문장 속 "OOO 결혼", "OOO 부친상"에서 이름을 찾을 때만 쓰는 흔한 성씨
  const SURNAMES = '김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반라왕금옥육인맹제모탁';
  const MOURN = /(부친상|모친상|빙부상|빙모상|시부상|시모상|조부상|조모상|본인상|배우자상|부인상|남편상)/;

  function cleanName(n) {
    n = String(n || '').trim();
    if (n.length === 4 && /(와|과|의|은|는|이|가|님|군|양|씨|을|를|께)$/.test(n)) n = n.slice(0, 3);
    if (n.length === 3 && /님$/.test(n)) n = n.slice(0, 2);
    return /^[가-힣]{2,4}$/.test(n) && !BAD_NAME.test(n) ? n : null;
  }

  function findPeople(text, type) {
    const out = [];
    const add = (raw, role) => {
      const name = cleanName(raw);
      if (name && !out.some(o => o.name === name)) out.push({ name, role });
    };
    const each = (re, fn) => { for (const m of text.matchAll(re)) fn(m); };

    each(/신랑\s*[:：]?\s*([가-힣]{2,4})/g, m => add(m[1], '신랑'));
    each(/신부\s*[:：]?\s*([가-힣]{2,4})/g, m => add(m[1], '신부'));
    each(/([가-힣]{2,4})\s*[♥♡❤&]\s*([가-힣]{2,4})/g, m => { add(m[1], '신랑'); add(m[2], '신부'); });
    each(new RegExp(`(?:^|[^가-힣])([${SURNAMES}][가-힣]{1,3})\\s*(?:님|씨)?\\s*(?:${TITLES}\\s*)?(?:의\\s*)?(?:결혼|${MOURN.source})`, 'g'), m => add(m[1], type === 'funeral' ? '상주' : '본인'));
    each(/상주\s*[:：]?\s*([^\n]+)/g, m => m[1].split(/[\s,·、/]+/).slice(0, 4).forEach(n => add(n, '상주')));
    each(/(?:장남|차남|삼남|장녀|차녀|삼녀|아들|딸|며느리|사위)\s*[:：]?\s*([가-힣]{2,4})/g, m => add(m[1], '유족'));
    return out.slice(0, 6);
  }

  function findDeceased(text) {
    const m = text.match(/故\s*([가-힣]{2,4})/) || text.match(/(?:^|[\s(\]])고\s+([가-힣]{2,4})\s*(?:님|씨)/m);
    return m ? cleanName(m[1]) : null;
  }

  /** 청첩장·부고 문자를 읽어 기록 초안을 만듭니다 */
  function parseInvitation(text, now = new Date()) {
    const src = String(text || '').replace(/\r/g, '');
    const lines = src.split('\n').map(s => s.trim()).filter(Boolean);
    const eventType = detectType(src);
    const date = findDate(src, now);
    const time = findTime(src);
    const place = findPlace(lines);
    const candidates = findPeople(src, eventType);

    const memo = [];
    if (eventType === 'wedding') {
      const groom = candidates.find(c => c.role === '신랑');
      const bride = candidates.find(c => c.role === '신부');
      if (groom && bride) memo.push(`신랑 ${groom.name} · 신부 ${bride.name}`);
      if (time) memo.push(time);
    } else if (eventType === 'funeral') {
      const mourn = src.match(MOURN);
      if (mourn) memo.push(mourn[1]);
      const dead = findDeceased(src);
      if (dead) memo.push(`故 ${dead}`);
      const balin = lines.find(l => l.includes('발인'));
      if (balin) memo.push(cleanLine(balin).slice(0, 30));
    } else if (time) {
      memo.push(time);
    }

    return { eventType, date, time, place, candidates, memo: memo.join(' · '), found: Boolean(date || place || candidates.length) };
  }

  // ---------- 축의금 명부 일괄 입력 ----------
  function toAmount(numStr, unit) {
    const n = parseFloat(numStr.replace(/,/g, ''));
    if (!isFinite(n) || n <= 0) return null;
    if (/만/.test(unit || '')) return Math.round(n * 10000);
    if (/천/.test(unit || '')) return Math.round(n * 1000);
    if (n < 1000) return Math.round(n * 10000); // "10"만 적으면 10만 원으로 봅니다
    return Math.round(n);
  }

  /** "홍길동 10만 회사" 같은 줄들을 [{name, amount, memo}]로 바꿉니다 */
  function parseBulk(text) {
    return String(text || '').split(/\r?\n/)
      .map((raw, i) => ({ raw: raw.trim(), line: i + 1 }))
      .filter(r => r.raw)
      .map(({ raw, line }) => {
        const s = raw.replace(/^\s*(?:\d+\s*[.)]\s+|[-•·*]\s*)/, '');
        const m = s.match(/(\d[\d,]*(?:\.\d+)?)\s*(만\s*원?|천\s*원?|원)?/);
        if (!m) return { line, raw, error: '금액을 찾지 못했어요' };
        const amount = toAmount(m[1], m[2]);
        let name = s.slice(0, m.index).replace(/[\s:：,|/]+$/, '').trim();
        let memo = s.slice(m.index + m[0].length).replace(/^[\s:：,|/]+/, '').trim();
        if (!name) {
          const parts = memo.split(/[\s,|/]+/);
          name = parts.shift() || '';
          memo = parts.join(' ');
        }
        memo = memo.replace(/^[(\[]\s*|\s*[)\]]$/g, '');
        if (!name) return { line, raw, error: '이름이 없어요' };
        if (!amount) return { line, raw, error: '금액을 확인해 주세요' };
        return { line, raw, name: name.slice(0, 40), amount, memo: memo.slice(0, 100) };
      });
  }

  MJ.parser = { parseInvitation, parseBulk, detectType, findDate };
})(typeof window !== 'undefined' ? window : globalThis);
