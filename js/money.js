/* 입금·송금·카드 결제 알림과 문자를 읽어 경조사비 후보로 바꿉니다 */
(function (g) {
  'use strict';
  const MJ = g.MJ;

  const NUM = String.raw`\d{1,3}(?:,\d{3})+|\d+`;
  const NAME = String.raw`[가-힣][가-힣*＊]{1,4}`;

  // 인증번호·광고·취소·송금 요청 문자는 건너뜁니다.
  const SKIP = /인증\s*번호|OTP|비밀\s*번호|\(광고\)|(?:승인|결제|송금|입금|출금|이체)\s*취소|취소\s*(?:승인|완료|되었|됐|처리)|요청했|요청이|정산\s*요청|청구/i;
  // 잔액·누적 금액은 거래 금액이 아니므로 먼저 지웁니다.
  const BALANCE = new RegExp(String.raw`(?:잔액|잔고|누적|잔여|사용\s*가능|이용\s*가능|한도|총\s*결제|포인트|적립)\s*(?:금액)?\s*[:：]?\s*-?(?:${NUM})\s*원?`, 'g');
  const CARD = /승인|일시불|할부|결제|체크카드|신용카드/;
  const IN_WORDS = /입금|받았|받으셨|들어왔|수취/;
  const OUT_WORDS = /출금|이체|송금|보냈|보내셨|보내드렸/;
  const GIVE_A = new RegExp(String.raw`(${NAME})\s*님?\s*(?:에게|께)(?!서)`, 'g');
  const RECV_A = new RegExp(String.raw`(${NAME})\s*님\s*(?:이|께서|으로부터)`, 'g');
  const LABEL = new RegExp(String.raw`(?:입금자|입금인|보낸\s*(?:분|이|사람)|받는\s*(?:분|이|사람)|의뢰인|송금인|예금주)\s*명?\s*[:：]?\s*(${NAME})`);

  const SOURCES = [
    ['카카오페이', /카카오\s*페이|kakao\s*pay/i],
    ['카카오뱅크', /카카오\s*뱅크/],
    ['토스뱅크', /토스\s*뱅크/],
    ['토스', /토스|toss/i],
    ['네이버페이', /네이버\s*페이|N\s*pay/i],
    ['신한카드', /신한\s*카드/], ['삼성카드', /삼성\s*카드/], ['현대카드', /현대\s*카드/],
    ['KB국민카드', /(?:KB|국민)\s*(?:국민)?\s*카드/], ['롯데카드', /롯데\s*카드/], ['우리카드', /우리\s*카드/],
    ['하나카드', /하나\s*카드/], ['BC카드', /BC\s*카드|비씨\s*카드/], ['NH농협카드', /(?:NH|농협)\s*(?:농협)?\s*카드/],
    ['케이뱅크', /케이\s*뱅크|K\s*bank/i],
    ['KB국민', /\bKB\b|국민\s*은행/], ['신한', /신한/], ['우리', /\[우리\]|우리\s*은행|우리\s*WON/],
    ['하나', /\[하나\]|하나\s*은행|하나,|하나원큐/], ['농협', /농협|\bNH\b/], ['IBK기업', /IBK|기업\s*은행|\[기업\]/],
    ['우체국', /우체국/], ['새마을금고', /새마을/], ['신협', /신협/], ['수협', /수협/], ['SC제일', /SC\s*제일|제일\s*은행/],
    ['씨티', /씨티/], ['iM뱅크', /iM\s*뱅크|대구\s*은행/], ['부산은행', /부산\s*은행/], ['경남은행', /경남\s*은행/],
    ['광주은행', /광주\s*은행/], ['전북은행', /전북\s*은행/], ['제주은행', /제주\s*은행/],
  ];

  const STOP = new Set(('입금 출금 이체 송금 승인 결제 일시불 할부 체크 신용 잔액 잔고 누적 계좌 통장 입출금 예금 적금 받기 보냄 받음 ' +
    '알림 안내 거래 내역 전자금융 타행 당행 자동 급여 이자 모바일 인터넷 오픈뱅킹 대체 현금 무통장 해외 국내 오전 오후 오늘 어제 ' +
    '고객 회원 본인 확인 완료 성공 실패 카드 은행 뱅크 페이 머니 사용 이용 금액 보냈어요 받았어요 보냈습니다 받았습니다 ' +
    '카카오 카카오톡 토스 케이뱅크 국민 신한 우리 하나 농협 기업 우체국 새마을 신협 수협 제일 씨티 대구 부산 경남 광주 전북 제주 ' +
    '산업 삼성 현대 롯데 비씨 네이버 웹발신 발신 문자 메시지 송금봉투 송금완료 입금완료 결제완료 승인완료 생활비 용돈 월세 관리비 ' +
    '수수료 면제 원금 정상 처리 내용 메모 받는분 보낸분 입금자 입금인 의뢰인 송금인 예금주 축의금 조의금 부조 경조사').split(' '));
  const NOT_NAME_END = /(은행|카드|뱅크|페이|통장|계좌|예금|적금|지점|센터|머니|증권|저축|금고|회사|마트|편의점|상사|산업|물산|전자|건설|상회|기업|공사|공단|협회|조합|병원|의원|약국|식당|카페|상점|마켓|스토어|보험|캐피탈|점|요|다|음|함|됨|에|에서|으로|에게|께|을|를|로)$/;
  // 월급·이자·요금처럼 경조사비가 아닌 거래 (android MoneyFilter.java 의 NOT_GIFT 와 같은 규칙)
  // '이자'는 뒤에 한글이 바로 이어지면(이자영 같은 이름) 빼지 않습니다.
  // '수수료'는 넣지 않습니다. 은행 문자에 '수수료 면제·0원'이 흔히 붙기 때문입니다.
  const NOT_GIFT = /급여|월급|상여|성과급|이자(?:지급|입금|수입)?(?![가-힣])|환급|카드\s*대금|보험료|관리비|공과금|요금|대출|월세|자동\s*이체|정기\s*이체/;

  const pad = n => String(n).padStart(2, '0');
  const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

  function nameLike(t) {
    t = String(t || '').trim().replace(/(님|씨)$/, '');
    if (!/^[가-힣][가-힣*＊]{1,4}$/.test(t)) return null;
    if (STOP.has(t) || NOT_NAME_END.test(t) || NOT_GIFT.test(t)) return null;
    return t.replace(/＊/g, '*');
  }

  function firstName(re, s) {
    re.lastIndex = 0;
    for (const m of s.matchAll(re)) { const n = nameLike(m[1]); if (n) return n; }
    return null;
  }

  // 금액이 여러 개면 문장에서 가장 먼저 나온 것을 거래 금액으로 봅니다.
  function findAmount(s) {
    const hits = [];
    const push = (re, val) => { for (const m of s.matchAll(re)) { const v = val(m); if (v >= 1000 && v <= 1e9) hits.push([m.index, v]); } };
    push(/(\d{1,3}(?:,\d{3})+|\d+)\s*원/g, m => +m[1].replace(/,/g, ''));
    push(/(\d+(?:\.\d+)?)\s*만\s*원/g, m => Math.round(parseFloat(m[1]) * 10000));
    push(/(?:입금|출금|이체|송금|승인|결제)\s*[:：]?\s*(\d{1,3}(?:,\d{3})+|\d{4,})(?![\d:/])/g, m => +m[1].replace(/,/g, ''));
    hits.sort((a, b) => a[0] - b[0]);
    return hits.length ? hits[0][1] : null;
  }

  function ymd(y, mo, d) {
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const s = `${y}-${pad(mo)}-${pad(d)}`;
    return MJ.isValidYMD(s) ? s : null;
  }

  // 연도가 없는 날짜는 지난 날짜로 봅니다(오늘보다 이틀 이상 뒤면 작년).
  function pastYear(mo, d, now) {
    let s = ymd(now.getFullYear(), mo, d);
    if (s && MJ.daysBetween(MJ.toYMD(now), s) > 1) s = ymd(now.getFullYear() - 1, mo, d);
    return s;
  }

  function findDate(s, now, fallbackTime) {
    let m = s.match(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/);
    if (m) { const v = ymd(+m[1], +m[2], +m[3]); if (v) return v; }
    m = s.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/) ||
      s.match(/(?:^|[^\d])(\d{1,2})\/(\d{1,2})(?![\d/])/m) ||
      s.match(/(?:^|[^\d.])(\d{1,2})\.(\d{1,2})\.?\s+\d{1,2}:\d{2}/m);
    if (m) { const v = pastYear(+m[1], +m[2], now); if (v) return v; }
    return MJ.toYMD(fallbackTime ? new Date(fallbackTime) : now);
  }

  function findTime(s) {
    let m = s.match(/(오전|오후)\s*(\d{1,2}):(\d{2})/);
    if (m) return `${pad((+m[2] % 12) + (m[1] === '오후' ? 12 : 0))}:${m[3]}`;
    m = s.match(/(?:^|[^\d])(\d{1,2}):(\d{2})(?!\d)/m);
    return m && +m[1] < 24 ? `${pad(+m[1])}:${m[2]}` : null;
  }

  function findSource(s, app) {
    for (const text of [app, s]) {
      if (!text) continue;
      const hit = SOURCES.find(([, re]) => re.test(text));
      if (hit) return hit[0];
    }
    return app ? String(app).slice(0, 20) : null;
  }

  // 카드 문자에서 시간 뒤에 오는 가맹점 이름을 찾습니다.
  function findMerchant(s) {
    const m = s.match(/\d{1,2}:\d{2}(?::\d{2})?[ \t]*([^\n]*)(?:\n([^\n]*))?/);
    let v = m ? (m[1].trim() || (m[2] || '').trim()) : '';
    v = v.replace(/\(주\)|㈜|주식회사/g, '').replace(/^[\s,·\-|]+|[\s,·\-|]+$/g, '').trim();
    if (!v || /^[\d,\s원]+$/.test(v)) return null;
    return v.slice(0, 30);
  }

  // 대화방 알림: 제목이 보낸 사람이고 본문이 "50,000원을 보냈어요"인 경우
  function chatSender(s, title, opts) {
    if (title && (opts.chat || /com\.kakao\.talk/.test(opts.pkg || ''))) {
      const n = nameLike(title);
      if (n) return n;
      const m = s.match(/^([가-힣]{2,5})\s*[:：]\s/m);
      if (m) return nameLike(m[1]);
    }
    let m = s.match(/^\[([^\]\n]{1,20})\]\s*\[(?:오전|오후)\s*\d{1,2}:\d{2}\]/m);
    if (m) return nameLike(m[1]);
    m = s.match(/^(?:20\d{2}[.년]\s*\d{1,2}[.월]\s*\d{1,2}[.일]?\s*)?(?:오전|오후)\s*\d{1,2}:\d{2},?\s*([^:\n,]{1,20}?)\s*:\s/m);
    return m ? nameLike(m[1]) : null;
  }

  function tokenName(s) {
    const cleaned = s
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/[()]/g, ' ')
      .replace(/\d[\d\-*＊/:.,]*/g, ' ');
    for (const t of cleaned.split(/[\s,·:：|/→>]+/)) {
      const n = nameLike(t);
      if (n) return n;
    }
    return null;
  }

  function hash(s) {
    let h = 5381;
    for (const ch of s) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
    return 'm' + h.toString(36);
  }

  /**
   * 알림·문자 한 건을 읽습니다.
   * opts: { now, time(알림 시각 ms), title(알림 제목), app(앱 이름), pkg(앱 패키지), chat }
   * 돌려주는 값: { id, raw, direction, kind, person, masked, amount, date, time, source, merchant, likely } 또는 null
   */
  function parse(text, opts = {}) {
    const now = opts.now || new Date();
    const title = String(opts.title || '').trim();
    const body = String(text || '').replace(/\r/g, '').replace(/\u00a0/g, ' ').trim();
    const full = title && !body.startsWith(title) ? `${title}\n${body}` : body;
    if (!full || SKIP.test(full)) return null;

    const s = full.replace(/\[\s*(?:Web\s*발신|국외\s*발신|국제\s*발신)\s*\]/gi, ' ');
    const plain = s.replace(BALANCE, ' ');
    const amount = findAmount(plain);
    if (!amount) return null;

    let direction, kind, person = null, merchant = null, n;
    const sender = chatSender(s, title, opts);
    if ((n = firstName(GIVE_A, plain))) { direction = 'give'; kind = 'transfer'; person = n; }
    else if ((n = firstName(RECV_A, plain))) { direction = 'receive'; kind = 'transfer'; person = n; }
    else if (sender && /보냈|송금|보내셨/.test(plain)) { direction = 'receive'; kind = 'transfer'; person = sender; }
    else if (CARD.test(plain) && !IN_WORDS.test(plain)) { direction = 'give'; kind = 'card'; merchant = findMerchant(plain); }
    else if (IN_WORDS.test(plain)) { direction = 'receive'; kind = 'deposit'; }
    else if (OUT_WORDS.test(plain)) { direction = 'give'; kind = /출금/.test(plain) ? 'withdraw' : 'transfer'; }
    else return null;

    if (!person && kind !== 'card') {
      const m = plain.match(LABEL);
      person = (m && nameLike(m[1])) || sender || tokenName(plain);
    }

    const date = findDate(s, now, opts.time);
    return {
      id: opts.id || hash(`${full}|${date}`),
      raw: full.slice(0, 300),
      direction, kind, person,
      masked: Boolean(person && person.includes('*')),
      amount, date,
      time: findTime(s) || (opts.time ? clock(new Date(opts.time)) : null),
      source: findSource(s, opts.app),
      merchant,
      likely: kind !== 'card' && amount >= 10000 && amount % 10000 === 0 && amount <= 5000000 && !NOT_GIFT.test(plain),
    };
  }

  /** 여러 건을 한꺼번에 붙여 넣은 글을 나눠서 읽습니다. */
  function parseMany(text, opts = {}) {
    const src = String(text || '').replace(/\r/g, '');
    const blocks = src.split(/\n\s*\n|(?=\[\s*Web\s*발신\s*\])/i).map(b => b.trim()).filter(Boolean);
    const out = [], seen = new Set();
    for (const block of blocks) {
      const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
      const perLine = lines.length > 1 ? lines.map(l => parse(l, opts)).filter(Boolean) : [];
      const list = perLine.length >= 2 ? perLine : [parse(block, opts)].filter(Boolean);
      for (const c of list) if (!seen.has(c.id)) { seen.add(c.id); out.push(c); }
    }
    return out;
  }

  const KIND_LABEL = { transfer: '송금', deposit: '입금', withdraw: '출금', card: '카드 결제' };

  /** 기록 메모용 설명: "카카오페이 송금", "신한카드 결제 · 더채플웨딩" */
  function describe(c) {
    const head = [c.source, KIND_LABEL[c.kind] || ''].filter(Boolean).join(' ');
    return c.merchant ? `${head} · ${c.merchant}` : head;
  }

  MJ.money = { parse, parseMany, describe, nameLike, hash, KIND_LABEL, NOT_GIFT, sourceOf: s => findSource(String(s || ''), null) };
})(typeof window !== 'undefined' ? window : globalThis);
