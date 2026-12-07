/* 마음장부 데이터 저장소 (브라우저 localStorage) */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const KEY = 'maeumjangbu.v1';
  const listeners = new Set();
  let state = load();

  function load() {
    try {
      const raw = g.localStorage && g.localStorage.getItem(KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (data && Array.isArray(data.entries)) return { version: 1, entries: data.entries.map(normalize) };
      }
    } catch (err) {
      console.warn('저장된 데이터를 읽지 못했어요', err);
    }
    return { version: 1, entries: [] };
  }

  function save() {
    try {
      g.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      console.error(err);
      if (MJ.ui) MJ.ui.toast('저장하지 못했어요. 저장 공간을 확인해 주세요.');
    }
    listeners.forEach(fn => fn());
  }

  /** 들어온 값을 안전한 기록 형태로 맞춥니다 */
  function normalize(e) {
    const amount = e.amount === null || e.amount === undefined || e.amount === '' ? null : Number(e.amount);
    return {
      id: e.id ? String(e.id) : MJ.uid(),
      direction: e.direction === 'receive' ? 'receive' : 'give',
      person: String(e.person || '').trim().slice(0, 40),
      relation: MJ.RELATIONS.some(r => r.key === e.relation) ? e.relation : 'acquaintance',
      eventType: MJ.EVENT_TYPES.some(t => t.key === e.eventType) ? e.eventType : 'other',
      date: MJ.isValidYMD(String(e.date)) ? e.date : MJ.today(),
      amount: amount === null || isNaN(amount) ? null : Math.max(0, Math.round(amount)),
      attended: e.attended !== false,
      place: String(e.place || '').trim().slice(0, 80),
      memo: String(e.memo || '').trim().slice(0, 300),
      createdAt: Number(e.createdAt) || Date.now(),
      updatedAt: Number(e.updatedAt) || Date.now(),
    };
  }

  const byDateDesc = (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt;

  const store = {
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    all() { return state.entries.slice().sort(byDateDesc); },
    get(id) { return state.entries.find(e => e.id === id) || null; },

    upsert(input) {
      const prev = input.id ? store.get(input.id) : null;
      const entry = normalize({ ...input, createdAt: prev ? prev.createdAt : Date.now(), updatedAt: Date.now() });
      if (prev) state.entries[state.entries.indexOf(prev)] = entry;
      else state.entries.push(entry);
      save();
      return entry;
    },
    addMany(list) { list.forEach(e => state.entries.push(normalize({ ...e, id: null }))); save(); },
    remove(id) { state.entries = state.entries.filter(e => e.id !== id); save(); },
    clear() { state.entries = []; save(); },

    /** 오늘 이후 일정 (가까운 순). 오늘 날짜라도 금액까지 적은 기록은 이미 끝난 일이라 '최근 기록'에만 보입니다. */
    upcoming() {
      const t = MJ.today();
      return state.entries
        .filter(e => e.date > t || (e.date === t && e.amount === null))
        .sort((a, b) => a.date.localeCompare(b.date));
    },
    /** 지났는데 금액을 안 적은 기록 */
    needsAmount() {
      const t = MJ.today();
      return state.entries.filter(e => e.date < t && e.amount === null).sort(byDateDesc);
    },

    stats(year) {
      const s = { give: 0, recv: 0, giveY: 0, recvY: 0, giveCountY: 0, recvCountY: 0 };
      for (const e of state.entries) {
        const a = e.amount || 0;
        const inYear = e.date.startsWith(String(year)) && e.amount !== null;
        if (e.direction === 'give') { s.give += a; if (inYear) { s.giveY += a; s.giveCountY++; } }
        else { s.recv += a; if (inYear) { s.recvY += a; s.recvCountY++; } }
      }
      s.balance = s.recv - s.give;
      return s;
    },

    /** 사람별로 묶은 주고받은 내역 */
    people() {
      const map = new Map();
      for (const e of store.all()) {
        const name = e.person || '(이름 없음)';
        let p = map.get(name);
        if (!p) {
          p = { name, given: 0, received: 0, count: 0, last: e.date, relation: e.relation, entries: [] };
          map.set(name, p);
        }
        if (e.direction === 'give') p.given += e.amount || 0;
        else p.received += e.amount || 0;
        p.count++;
        p.entries.push(e);
      }
      return Array.from(map.values()).map(p => ({ ...p, balance: p.received - p.given }));
    },
    person(name) { return store.people().find(p => p.name === name) || null; },
    names() {
      return Array.from(new Set(state.entries.map(e => e.person).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ko'));
    },
    lastReceivedFrom(name) {
      return store.all().find(e => e.person === name && e.direction === 'receive' && e.amount) || null;
    },
    lastGivenTo(name) {
      return store.all().find(e => e.person === name && e.direction === 'give' && e.amount) || null;
    },

    // ---------- 백업 ----------
    exportJSON() {
      return JSON.stringify({ app: 'maeumjangbu', version: 1, exportedAt: new Date().toISOString(), entries: state.entries }, null, 2);
    },
    /** 백업 파일 병합. 같은 id는 건너뜁니다. 추가된 건수를 돌려줍니다. */
    importJSON(text) {
      const data = JSON.parse(text);
      const list = Array.isArray(data) ? data : data && data.entries;
      if (!Array.isArray(list)) throw new Error('마음장부 백업 파일이 아니에요.');
      const ids = new Set(state.entries.map(e => e.id));
      let added = 0;
      for (const raw of list) {
        if (!raw || typeof raw !== 'object') continue;
        const e = normalize(raw);
        if (ids.has(e.id)) continue;
        state.entries.push(e);
        ids.add(e.id);
        added++;
      }
      save();
      return added;
    },
    exportCSV() {
      const head = ['날짜', '구분', '이름', '관계', '행사', '금액', '참석', '장소', '메모'];
      const rows = store.all().map(e => [
        e.date, e.direction === 'give' ? '낸 돈' : '받은 돈', e.person, MJ.relationLabel(e.relation),
        MJ.typeOf(e.eventType).label, e.amount ?? '', e.attended ? '참석' : '불참', e.place, e.memo,
      ]);
      const cell = v => {
        let s = String(v ?? '');
        if (/^[=+\-@]/.test(s)) s = "'" + s; // 엑셀 수식 실행 방지
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      };
      return '﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
    },

    /** 둘러보기용 예시 데이터 */
    sampleData() {
      const d = n => MJ.addDays(MJ.today(), n);
      const mine = { direction: 'receive', eventType: 'wedding', date: d(-910), place: '라온웨딩홀', attended: true };
      return [
        { ...mine, person: '김민수', relation: 'friend', amount: 100000, memo: '내 결혼식' },
        { ...mine, person: '이수진', relation: 'colleague', amount: 50000, attended: false, memo: '내 결혼식' },
        { ...mine, person: '박지훈', relation: 'closeFriend', amount: 300000, memo: '내 결혼식 · 사회 봐 줌' },
        { ...mine, person: '최유나', relation: 'relative', amount: 200000, memo: '사촌' },
        { ...mine, person: '정다은', relation: 'acquaintance', amount: 50000, memo: '' },
        { direction: 'give', person: '이수진', relation: 'colleague', eventType: 'funeral', date: d(-200), amount: 50000, place: '한빛병원 장례식장', memo: '부친상' },
        { direction: 'give', person: '한상우', relation: 'friend', eventType: 'dol', date: d(-120), amount: 100000, memo: '첫째 돌' },
        { direction: 'give', person: '박지훈', relation: 'closeFriend', eventType: 'feast', date: d(-60), amount: 100000, memo: '아버님 칠순' },
        { direction: 'give', person: '오세진', relation: 'colleague', eventType: 'opening', date: d(-25), amount: 50000, memo: '카페 개업' },
        { direction: 'give', person: '최유나', relation: 'relative', eventType: 'funeral', date: d(-3), amount: null, place: '한빛병원 장례식장', memo: '조모상' },
        { direction: 'give', person: '김민수', relation: 'friend', eventType: 'wedding', date: d(19), amount: null, place: '하늘정원 컨벤션 3층', memo: '오후 12시 30분' },
        { direction: 'give', person: '정다은', relation: 'acquaintance', eventType: 'wedding', date: d(47), amount: null, place: '그랜드호텔 2층', memo: '' },
      ];
    },
  };

  // 다른 탭에서 바뀐 내용 반영
  if (g.addEventListener) {
    g.addEventListener('storage', e => {
      if (e.key === KEY) { state = load(); listeners.forEach(fn => fn()); }
    });
  }

  MJ.store = store;
})(typeof window !== 'undefined' ? window : globalThis);
