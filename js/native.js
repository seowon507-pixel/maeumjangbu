/* 안드로이드 앱(마음장부 앱)과 이어 주는 부분. 웹 브라우저에서는 MJ.native가 null입니다. */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const N = g.MJNative;
  MJ.PRIVACY_URL = 'https://seowon507-pixel.github.io/maeumjangbu/privacy.html';
  if (!N) { MJ.native = null; return; }

  const PROMO_KEY = 'maeumjangbu.detectPromoHidden';
  const parse = (s, fallback) => { try { return JSON.parse(s); } catch (err) { return fallback; } };
  const options = () => Object.assign({ consent: false, cards: false }, parse(N.getOptions(), {}));
  const setOptions = patch => N.setOptions(JSON.stringify(Object.assign(options(), patch)));
  const remove = ids => { if (ids.length) N.removePending(JSON.stringify(ids)); };
  let wasEnabled = null;

  /** 알림에서 모아 둔 내역을 읽어 후보로 바꿉니다. 읽지 못한 알림은 지웁니다. */
  function pendingList() {
    const list = [], unreadable = [];
    for (const p of parse(N.getPending(), [])) {
      const c = MJ.money.parse(p.text, { title: p.title, app: p.app, pkg: p.pkg, time: p.time, id: p.id });
      if (c) list.push(c); else unreadable.push(p.id);
    }
    remove(unreadable);
    return list.sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  }

  function isEnabled() { return options().consent && N.hasAccess(); }

  function openInbox() {
    const list = pendingList();
    if (!list.length) { MJ.ui.toast('확인할 내역이 없어요'); MJ.refresh(); return; }
    MJ.forms.openReview(list, {
      title: '알림에서 찾은 내역',
      lead: '입금·송금 알림에서 찾은 내역이에요. 경조사비만 골라 저장하고, 나머지는 지워 주세요.',
      keepOpen: true,
      onSaved: ids => { remove(ids); MJ.refresh(); },
      onDismiss: ids => { remove(ids); MJ.refresh(); },
    });
  }

  // 알림 접근 권한을 요청하기 전에 무엇을 왜 읽는지 알리고 동의를 받습니다.
  function openConsent() {
    MJ.ui.openSheet({
      title: '입금·송금 알림 자동 확인',
      body: `
        <p class="lead">카카오페이·토스·은행 앱과 문자로 오는 입금·송금 알림을 읽어, 경조사비일 수 있는 내역을 찾아 드려요.</p>
        <ul class="consent">
          <li><strong>읽는 것:</strong> 휴대폰에 오는 알림의 제목과 내용이에요. 그중 금액이 적힌 입금·송금 알림만 골라요.</li>
          <li><strong>저장하는 것:</strong> 만 원 단위 입금·송금 알림의 보낸 사람, 금액, 시간이에요. 나머지 알림은 저장하지 않고 바로 버려요.</li>
          <li><strong>보내지 않아요:</strong> 모든 내용은 이 휴대폰 안에만 저장되고, 서버나 다른 곳으로 보내지 않아요.</li>
          <li>설정에서 언제든 끌 수 있어요. 꺼도 지금까지 저장한 기록은 그대로예요.</li>
        </ul>
        <div class="info mt-16">동의하면 휴대폰 설정 화면이 열려요. '마음장부'를 찾아 알림 접근을 허용해 주세요.</div>
        <p class="hint">'제한된 설정'이라는 안내가 나오면 휴대폰 설정 → 애플리케이션 → 마음장부 → 오른쪽 위 ⋮ → '제한된 설정 허용'을 누른 뒤 다시 해 주세요.</p>
        <button type="button" class="btn btn-block mt-16" data-action="agree">동의하고 설정 열기</button>
        <button type="button" class="btn btn-ghost btn-block mt-8" data-action="later">나중에</button>
        <p class="hint mt-12"><a href="#" data-action="privacy">개인정보처리방침 보기</a></p>`,
      onMount(sheet) {
        MJ.ui.onAction(sheet, {
          agree() {
            setOptions({ consent: true });
            MJ.ui.closeSheet();
            if (N.hasAccess()) { afterEnabled(); return; }
            N.openAccessSettings();
          },
          later() {
            localStorage.setItem(PROMO_KEY, '1');
            MJ.ui.closeSheet();
            MJ.refresh();
          },
          privacy: () => N.openUrl(MJ.PRIVACY_URL),
        });
      },
    });
  }

  function afterEnabled() {
    wasEnabled = true;
    MJ.ui.toast('알림 자동 확인을 켰어요');
    if (!N.canNotify()) N.requestNotify();
    MJ.refresh();
  }

  function openDetectSettings() {
    if (!isEnabled()) { openConsent(); return; }
    const opt = options();
    MJ.ui.openSheet({
      title: '알림 자동 확인',
      body: `
        <div class="switch-row"><span><strong>입금·송금 알림</strong><span>카카오페이·토스·은행·문자 알림에서 찾아요</span></span><span class="badge">켜짐</span></div>
        <div class="switch-row"><span><strong>카드 결제 알림도 찾기</strong><span>화환·선물처럼 카드로 낸 경조사비</span></span>
          ${MJ.ui.seg('cards', [{ key: 'off', label: '끔' }, { key: 'on', label: '켬' }], opt.cards ? 'on' : 'off')}</div>
        ${N.canNotify() ? '' : '<div class="info mt-12">찾은 내역을 알림으로 알려 드리려면 알림 권한이 필요해요. <a href="#" data-action="notify">권한 허용</a></div>'}
        <button type="button" class="btn btn-ghost btn-block mt-16" data-action="off">자동 확인 끄기</button>
        <p class="hint mt-12">끄면 휴대폰 설정 화면이 열려요. '마음장부'의 알림 접근 허용도 꺼 주세요.</p>`,
      onMount(sheet) {
        MJ.ui.bindChoices(sheet, (name, value) => { if (name === 'cards') setOptions({ cards: value === 'on' }); });
        MJ.ui.onAction(sheet, {
          notify: () => N.requestNotify(),
          off() {
            setOptions({ consent: false });
            MJ.ui.closeSheet();
            MJ.ui.toast('알림 자동 확인을 껐어요');
            N.openAccessSettings();
          },
        });
      },
    });
  }

  /** 앱(네이티브)에서 보내는 신호 */
  function emit(type, data) {
    switch (type) {
      case 'pending':
        if (!document.getElementById('sheetRoot').classList.contains('is-open')) MJ.refresh();
        break;
      case 'open-inbox':
        openInbox();
        break;
      case 'shared':
        if (data) MJ.forms.openPaste(String(data));
        break;
      case 'resume': {
        const now = isEnabled();
        if (wasEnabled === false && now) afterEnabled();
        else if (!document.getElementById('sheetRoot').classList.contains('is-open')) MJ.refresh();
        wasEnabled = now;
        break;
      }
      case 'file-saved':
        MJ.ui.toast('파일을 저장했어요');
        break;
      case 'file-failed':
        MJ.ui.toast('파일을 저장하지 못했어요');
        break;
      default:
    }
  }

  MJ.native = {
    pendingCount: () => pendingList().length,
    isEnabled,
    promoHidden: () => localStorage.getItem(PROMO_KEY) === '1',
    openInbox,
    openConsent,
    openDetectSettings,
    readClipboard: () => N.readClipboard(),
    saveFile: (name, content, mime) => N.saveFile(name, content, mime),
    openUrl: url => N.openUrl(url),
    version: () => N.appVersion(),
    emit,
    ready() { wasEnabled = isEnabled(); N.ready(); },
  };
})(window);
