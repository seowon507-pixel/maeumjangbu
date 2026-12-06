/* 축의금·조의금 추천 계산 */
(function (g) {
  'use strict';
  const MJ = g.MJ;

  // 자주 쓰는 금액 단위(만 원). 숫자 4가 들어간 금액은 넣지 않았습니다.
  const NICE = [3, 5, 7, 10, 15, 20, 30, 50, 70, 100, 150, 200, 300, 500];

  // 관계별 [불참, 참석] 기준 금액(만 원)
  const BASE = {
    wedding: { family: [30, 50], relative: [10, 20], closeFriend: [10, 20], friend: [5, 10], colleague: [5, 10], acquaintance: [5, 10], other: [5, 10] },
    funeral: { family: [30, 30], relative: [10, 10], closeFriend: [10, 10], friend: [5, 10], colleague: [5, 5], acquaintance: [5, 5], other: [5, 5] },
    dol: { family: [20, 30], relative: [10, 10], closeFriend: [10, 20], friend: [5, 10], colleague: [5, 10], acquaintance: [5, 5], other: [5, 5] },
    feast: { family: [30, 50], relative: [10, 20], closeFriend: [10, 10], friend: [5, 10], colleague: [5, 5], acquaintance: [5, 5], other: [5, 5] },
    opening: { family: [10, 20], relative: [5, 10], closeFriend: [10, 10], friend: [5, 10], colleague: [5, 5], acquaintance: [3, 5], other: [3, 5] },
    other: { family: [10, 20], relative: [5, 10], closeFriend: [10, 10], friend: [5, 10], colleague: [5, 5], acquaintance: [3, 5], other: [3, 5] },
  };

  // 동반 1인당 식대 추정(만 원)
  const MEAL = { general: 6, hotel: 10, dol: 5, feast: 5 };

  const ENVELOPE = {
    wedding: { word: '祝結婚', read: '축결혼', alt: '祝華婚(축화혼)도 많이 써요.' },
    funeral: { word: '賻儀', read: '부의', alt: '謹弔(근조)도 많이 써요.' },
    dol: { word: '祝첫돌', read: '축 첫돌', alt: '祝儀(축의)라고 써도 돼요.' },
    feast: { word: '祝壽宴', read: '축수연', alt: '칠순은 祝古稀(축고희), 회갑은 祝回甲(축회갑)이라고도 써요.' },
    opening: { word: '祝開業', read: '축개업', alt: '집들이는 祝入宅(축입택)이라고 써요.' },
    other: { word: '祝儀', read: '축의', alt: '행사에 맞는 문구로 바꿔 써도 돼요.' },
  };

  const TIPS = {
    wedding: '계좌로 보낼 때는 이름 앞에 소속을 붙이면(예: 회사 홍길동) 상대가 알아보기 쉬워요.',
    funeral: '조의금은 3·5·7만 원처럼 홀수로 내는 관례가 있어요. 10만 원부터는 신경 쓰지 않아도 돼요.',
    dol: '금값이 올라 금반지 대신 현금이나 아기 선물을 주는 경우가 많아요.',
    feast: '형제·사촌끼리 금액을 미리 맞추는 경우가 많으니 한 번 물어보세요.',
    opening: '현금 대신 휴지·세제·화분 같은 선물을 해도 좋아요.',
    other: '상대와의 관계와 지난번 주고받은 금액을 함께 떠올려 보세요.',
  };

  const snapUp = v => NICE.find(n => n >= v - 1e-9) ?? Math.ceil(v / 50) * 50;
  // 가장 가까운 금액 단위로(같은 거리면 큰 쪽)
  const snapNear = v => NICE.reduce((best, n) => (Math.abs(n - v) < Math.abs(best - v) || (Math.abs(n - v) === Math.abs(best - v) && n > best) ? n : best), NICE[0]);
  const stepUp = v => NICE.find(n => n > v) ?? Math.ceil((v + 1) / 50) * 50;
  const stepDown = v => [...NICE].reverse().find(n => n < v) ?? NICE[0];

  /**
   * @param {{eventType:string, relation:string, attend:boolean, venue:'general'|'hotel', companions:number, person:string}} input
   */
  function recommend(input) {
    const type = BASE[input.eventType] ? input.eventType : 'other';
    const rel = BASE[type][input.relation] ? input.relation : 'other';
    const attend = input.attend !== false;
    const venue = input.venue === 'hotel' ? 'hotel' : 'general';
    const companions = Math.max(0, Math.min(10, Number(input.companions) || 0));
    const name = String(input.person || '').trim();
    const reasons = [];

    let base = BASE[type][rel][attend ? 1 : 0];
    const how = type === 'funeral' ? (attend ? '직접 조문하면' : '조의금만 보내면') : (attend ? '참석하면' : '불참하면');
    reasons.push(`관계가 '${MJ.relationLabel(rel)}'이고 ${how} 보통 ${base}만 원 선이에요.`);

    if (type === 'wedding' && attend && venue === 'hotel') {
      base += 5;
      reasons.push('호텔 예식은 1인 식대가 10만 원을 넘는 경우가 많아 조금 더 얹었어요.');
    }
    const meal = type === 'wedding' ? MEAL[venue] : MEAL[type];
    if (attend && companions > 0 && meal) {
      base += companions * meal;
      reasons.push(`함께 가는 ${companions}명의 식대(1인 약 ${meal}만 원)를 더했어요.`);
    }
    let rec = snapNear(base);

    // 받은 만큼 돌려주기(품앗이)
    const received = name && MJ.store ? MJ.store.lastReceivedFrom(name) : null;
    if (received) {
      const years = MJ.daysBetween(received.date, MJ.today()) / 365.25;
      let target = snapUp(received.amount / 10000);
      if (years >= 5) target = stepUp(target);
      if (target > rec) {
        rec = target;
        reasons.push(`${MJ.formatDate(received.date)}에 ${name}님께 ${MJ.formatWon(received.amount)}을 받았어요. 받은 만큼은 돌려주는 게 기본이라 금액을 맞췄어요.` +
          (years >= 5 ? ' 5년 넘게 지나 물가를 생각해 한 단계 올렸어요.' : ''));
      } else {
        reasons.push(`${name}님께 예전에 받은 ${MJ.formatWon(received.amount)}보다 적지 않아요.`);
      }
    }
    if (rel === 'family') reasons.push('가족은 집안 관례나 형제끼리 맞춘 금액을 따르는 경우가 많아요.');

    const tips = [TIPS[type]];
    if (type !== 'funeral') tips.push('4만 원처럼 숫자 4가 들어간 금액은 피하는 편이에요.');

    return {
      amount: rec * 10000,
      low: stepDown(rec) * 10000,
      high: stepUp(rec) * 10000,
      reasons,
      tips,
      envelope: ENVELOPE[type],
      received,
      given: name && MJ.store ? MJ.store.lastGivenTo(name) : null,
    };
  }

  MJ.calc = { recommend, NICE, snapUp, stepUp, stepDown };
})(typeof window !== 'undefined' ? window : globalThis);
