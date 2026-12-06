/* 마음장부 시작점: 탭 이동과 화면 그리기 */
(function (g) {
  'use strict';
  const MJ = g.MJ;
  const TABS = ['home', 'ledger', 'people', 'calc'];
  let currentTab = null;

  function parseHash() {
    const [tab, qs] = location.hash.replace(/^#/, '').split('?');
    return { tab: TABS.includes(tab) ? tab : 'home', params: Object.fromEntries(new URLSearchParams(qs || '')) };
  }

  /** 탭 이동. 예: MJ.go('calc', { id: '...' }) */
  MJ.go = function (tab, params) {
    const pairs = Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '');
    const qs = new URLSearchParams(pairs).toString();
    const hash = `#${tab}${qs ? '?' + qs : ''}`;
    MJ.ui.closeSheet();
    if (location.hash === hash) render();
    else location.hash = hash;
  };

  function render() {
    const { tab, params } = parseHash();
    const view = MJ.views[tab];
    view.render(document.getElementById('view'), params);
    document.getElementById('pageTitle').textContent = view.title;
    document.title = tab === 'home' ? '마음장부 - 경조사 장부' : `${view.title} - 마음장부`;
    document.querySelectorAll('.tab').forEach(a => {
      const on = a.dataset.tab === tab;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (currentTab !== tab) {
      g.scrollTo(0, 0);
      currentTab = tab;
    }
  }

  g.addEventListener('hashchange', () => { MJ.ui.closeSheet(); render(); });
  MJ.store.onChange(render);
  document.getElementById('fab').addEventListener('click', () => MJ.forms.openEntry());
  document.getElementById('settingsBtn').addEventListener('click', () => MJ.forms.openSettings());

  // 홈 화면 설치(PWA)
  g.addEventListener('beforeinstallprompt', e => { MJ.installPrompt = e; });
  g.addEventListener('appinstalled', () => { MJ.installPrompt = null; });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    g.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(err => console.warn('오프라인 기능을 켜지 못했어요', err));
    });
  }

  render();
})(window);
