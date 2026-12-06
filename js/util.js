/* 마음장부 공용 상수와 도우미 함수 */
(function (g) {
  'use strict';
  const MJ = g.MJ = g.MJ || {};

  MJ.EVENT_TYPES = [
    { key: 'wedding', label: '결혼', icon: '💍', color: '#E8618C' },
    { key: 'funeral', label: '장례', icon: '🕊️', color: '#6B7684' },
    { key: 'dol', label: '돌잔치', icon: '🎂', color: '#E9A100' },
    { key: 'feast', label: '칠순·회갑', icon: '🎉', color: '#E86A2C' },
    { key: 'opening', label: '개업·집들이', icon: '🏠', color: '#12A37F' },
    { key: 'other', label: '기타', icon: '✉️', color: '#7C5CDB' },
  ];

  MJ.RELATIONS = [
    { key: 'family', label: '가족' },
    { key: 'relative', label: '친척' },
    { key: 'closeFriend', label: '절친' },
    { key: 'friend', label: '친구' },
    { key: 'colleague', label: '직장 동료' },
    { key: 'acquaintance', label: '지인' },
    { key: 'other', label: '기타' },
  ];

  MJ.typeOf = key => MJ.EVENT_TYPES.find(t => t.key === key) || MJ.EVENT_TYPES[MJ.EVENT_TYPES.length - 1];
  MJ.relationLabel = key => (MJ.RELATIONS.find(r => r.key === key) || MJ.RELATIONS[MJ.RELATIONS.length - 1]).label;

  // ---------- 금액 ----------
  /** 100000 → "10만 원", 1234000 → "123만 4,000원" */
  MJ.formatWon = function (n) {
    if (n === null || n === undefined || isNaN(n)) return '미정';
    const sign = n < 0 ? '-' : '';
    n = Math.abs(Math.round(n));
    if (n === 0) return '0원';
    const eok = Math.floor(n / 1e8);
    const man = Math.floor((n % 1e8) / 1e4);
    const rest = n % 1e4;
    const parts = [];
    if (eok) parts.push(eok.toLocaleString('ko-KR') + '억');
    if (man) parts.push(man.toLocaleString('ko-KR') + '만');
    if (rest) parts.push(rest.toLocaleString('ko-KR') + '원');
    return sign + parts.join(' ') + (rest ? '' : ' 원');
  };

  /** 칩 표시용: 50000 → "5만" */
  MJ.shortWon = n => (n % 10000 === 0 ? (n / 10000).toLocaleString('ko-KR') + '만' : n.toLocaleString('ko-KR'));

  /** "100,000원" → 100000, 빈 값 → null */
  MJ.parseWon = function (str) {
    const digits = String(str ?? '').replace(/[^\d]/g, '').slice(0, 11);
    return digits ? parseInt(digits, 10) : null;
  };

  // ---------- 날짜 (항상 기기 현지 날짜 기준) ----------
  const pad = n => String(n).padStart(2, '0');
  MJ.toYMD = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  MJ.today = () => MJ.toYMD(new Date());
  MJ.parseYMD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  MJ.isValidYMD = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && MJ.toYMD(MJ.parseYMD(s)) === s;
  MJ.addDays = (ymd, n) => { const d = MJ.parseYMD(ymd); d.setDate(d.getDate() + n); return MJ.toYMD(d); };

  /** b - a (일) */
  MJ.daysBetween = function (a, b) {
    const [y1, m1, d1] = a.split('-').map(Number);
    const [y2, m2, d2] = b.split('-').map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5);
  };

  MJ.dday = function (ymd) {
    const n = MJ.daysBetween(MJ.today(), ymd);
    return n === 0 ? 'D-DAY' : n > 0 ? `D-${n}` : `D+${-n}`;
  };

  /** "2026. 3. 14 (토)" */
  MJ.formatDate = function (ymd, opts = {}) {
    const d = MJ.parseYMD(ymd);
    const w = '일월화수목금토'[d.getDay()];
    const y = opts.noYear ? '' : `${d.getFullYear()}. `;
    return `${y}${d.getMonth() + 1}. ${d.getDate()} (${w})`;
  };

  /** "3일 전", "8개월 전", "2년 전" */
  MJ.ago = function (ymd) {
    const days = MJ.daysBetween(ymd, MJ.today());
    if (days < 0) return MJ.dday(ymd);
    if (days === 0) return '오늘';
    if (days < 31) return `${days}일 전`;
    const months = Math.floor(days / 30.44);
    if (months < 12) return `${months}개월 전`;
    return `${Math.floor(days / 365.25)}년 전`;
  };

  // ---------- DOM ----------
  MJ.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  MJ.$ = (sel, root = document) => root.querySelector(sel);
  MJ.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  MJ.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const AVATAR_COLORS = ['#5B8DEF', '#E8618C', '#12A37F', '#E86A2C', '#7C5CDB', '#E9A100', '#3BA5C4', '#C2557A'];
  MJ.avatarColor = function (name) {
    let h = 0;
    for (const ch of String(name)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
  };

  /** 텍스트를 파일로 내려받기. 바로 저장했으면 true(안드로이드 앱은 저장 위치를 고른 뒤 따로 알려 줍니다) */
  MJ.download = function (filename, content, type) {
    if (MJ.native) { MJ.native.saveFile(filename, content, type); return false; }
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  };
})(typeof window !== 'undefined' ? window : globalThis);
