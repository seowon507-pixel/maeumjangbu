/* 설정 · 백업 시트 */
(function (g) {
  'use strict';
  const MJ = g.MJ;

  const row = (action, icon, title, sub) => `
    <div class="item" role="button" tabindex="0" data-action="${action}">
      <div class="item-ico" aria-hidden="true">${icon}</div>
      <div class="item-main"><div class="item-title">${title}</div><div class="item-meta">${sub}</div></div>
    </div>`;

  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  function openInstallHelp() {
    MJ.ui.openSheet({
      title: '홈 화면에 설치하기',
      body: `
        <div class="info"><strong>안드로이드 (크롬·삼성 인터넷)</strong><br>브라우저 메뉴(⋮ 또는 ≡) → '홈 화면에 추가' 또는 '앱 설치'</div>
        <div class="info"><strong>아이폰 (사파리)</strong><br>아래쪽 공유 버튼 → '홈 화면에 추가'</div>
        <p class="hint mt-12">휴대폰에 설치하려면 마음장부를 https 주소로 올려 두어야 해요. 컴퓨터에서 미리 볼 때는 설치 메뉴가 안 보일 수 있어요.</p>
        <button type="button" class="btn btn-block mt-16" data-close>확인</button>`,
    });
  }

  function openSettings() {
    const count = MJ.store.all().length;
    const app = Boolean(MJ.native);
    const where = app ? '이 휴대폰 안에만' : '이 기기의 브라우저에만';
    MJ.ui.openSheet({
      title: '설정 · 백업',
      body: `
        <div class="info">기록은 ${where} 저장돼요(지금 <strong>${count}건</strong>). 휴대폰을 바꾸거나 ${app ? '앱을 지우기' : '브라우저 데이터를 지우기'} 전에 꼭 백업해 두세요.</div>
        ${app ? `<div class="list mt-16">${row('detect', '🔔', '입금·송금 알림 자동 확인', MJ.native.isEnabled() ? '켜짐 · 알림에서 경조사비를 찾고 있어요' : '꺼짐 · 눌러서 켤 수 있어요')}</div>` : ''}
        <div class="list mt-16">
          ${row('backup', '💾', '백업 파일 저장', 'JSON 파일로 저장해요')}
          ${row('restore', '📂', '백업 불러오기', '같은 기록은 건너뛰고 합쳐요')}
          ${row('csv', '📊', '엑셀용 CSV 저장', '엑셀·구글 시트에서 열 수 있어요')}
          ${row('bank', '🏦', '거래내역 가져오기', '은행 거래내역 엑셀에서 경조사비를 골라요')}
          ${app ? '' : row('install', '📱', '홈 화면에 앱 설치', isStandalone() ? '이미 앱으로 실행 중이에요' : '앱처럼 바로 열 수 있어요')}
          ${row('sample', '🧪', '예시 데이터 넣기', '기능을 둘러볼 수 있게 12건을 넣어요')}
          ${row('privacy', '📄', '개인정보처리방침', '기록은 서버로 보내지 않아요')}
        </div>
        <input type="file" id="s-file" accept="application/json,.json" hidden>
        <button type="button" class="btn btn-danger btn-block mt-16" data-role="wipe"${count ? '' : ' disabled'}>모든 기록 삭제</button>
        <p class="hint mt-12">추천 금액은 흔히 쓰는 관례를 바탕으로 한 참고용이에요. · 마음장부 ${app ? `앱 ${MJ.esc(MJ.native.version())}` : 'v1.1'}</p>`,
      onMount(sheet) {
        const file = sheet.querySelector('#s-file');
        file.addEventListener('change', async () => {
          const f = file.files[0];
          if (!f) return;
          try {
            const added = MJ.store.importJSON(await f.text());
            MJ.ui.closeSheet();
            MJ.ui.toast(added ? `${added}건을 불러왔어요` : '새로 불러올 기록이 없어요');
          } catch (err) {
            MJ.ui.toast(err instanceof SyntaxError ? '파일을 읽을 수 없어요' : err.message);
          } finally {
            file.value = '';
          }
        });

        MJ.ui.onAction(sheet, {
          detect: () => MJ.native.openDetectSettings(),
          backup() {
            if (MJ.download(`마음장부-백업-${MJ.today()}.json`, MJ.store.exportJSON(), 'application/json')) MJ.ui.toast('백업 파일을 저장했어요');
          },
          restore() { file.click(); },
          csv() {
            if (MJ.download(`마음장부-${MJ.today()}.csv`, MJ.store.exportCSV(), 'text/csv;charset=utf-8')) MJ.ui.toast('CSV 파일을 저장했어요');
          },
          bank: () => MJ.forms.openBankImport(),
          async install() {
            if (isStandalone()) { MJ.ui.toast('이미 앱으로 실행 중이에요'); return; }
            if (!MJ.installPrompt) { openInstallHelp(); return; }
            MJ.installPrompt.prompt();
            const choice = await MJ.installPrompt.userChoice;
            MJ.installPrompt = null;
            if (choice.outcome === 'accepted') MJ.ui.toast('홈 화면에 추가했어요');
          },
          sample() {
            MJ.store.addMany(MJ.store.sampleData());
            MJ.ui.closeSheet();
            MJ.go('home');
            MJ.ui.toast('예시 데이터 12건을 넣었어요');
          },
          privacy() {
            if (MJ.native) MJ.native.openUrl(MJ.PRIVACY_URL);
            else g.open('privacy.html', '_blank', 'noopener');
          },
        });

        MJ.ui.armButton(sheet.querySelector('[data-role="wipe"]'), `한 번 더 누르면 ${count}건 모두 삭제`, () => {
          MJ.store.clear();
          MJ.ui.closeSheet();
          MJ.ui.toast('모든 기록을 지웠어요');
        });
      },
    });
  }

  MJ.forms = MJ.forms || {};
  MJ.forms.openSettings = openSettings;
})(window);
