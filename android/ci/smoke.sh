#!/usr/bin/env bash
# 에뮬레이터 시험
#   앱 설치 → 첫 화면 → 가짜 입금·송금 알림 → 저장된 알림 확인 → 알림 내역 저장
#   → 다른 앱에서 공유받기 → 뒤로 가기 → 앱을 다시 켜도 기록이 남는지
# 사용법: bash android/ci/smoke.sh <디버그 APK> <결과 폴더>
set -u
APK="$1"
OUT="$2"
PKG=io.github.seowon507pixel.maeumjangbu
ACT="$PKG/.MainActivity"
mkdir -p "$OUT"
FAIL=0

pass() { echo "OK   $1"; }
fail() { echo "FAIL $1"; FAIL=1; }
has() { grep -q -- "$2" "$1" 2>/dev/null; }
expect() { if has "$1" "$2"; then pass "$3"; else fail "$3 (찾는 글자: $2)"; fi; }
expect_not() { if has "$1" "$2"; then fail "$3 (없어야 할 글자: $2)"; else pass "$3"; fi; }

# 화면을 찍고, 화면 글자(접근성 트리)를 저장합니다.
snap() {
  sleep "${2:-3}"
  adb exec-out screencap -p > "$OUT/$1.png"
  for _ in 1 2 3; do
    if adb shell uiautomator dump /data/local/tmp/ui.xml > /dev/null 2>&1 \
      && adb pull /data/local/tmp/ui.xml "$OUT/$1.xml" > /dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo "" > "$OUT/$1.xml"
}

# 웹 화면의 글자까지 읽혔는지 (앱을 막 켰을 때는 창 틀만 잡히기도 합니다)
dump_ok() { [ "$(wc -c < "$OUT/$1.xml" 2>/dev/null || echo 0)" -gt 4000 ]; }

# 글자가 보일 때까지 기다립니다: wait_for <이름> <글자> <최대 초>
wait_for() {
  local start=$SECONDS
  while :; do
    snap "$1" 2
    has "$OUT/$1.xml" "$2" && return 0
    [ $((SECONDS - start)) -ge "${3:-30}" ] && return 1
  done
}

# 글자가 사라질 때까지 기다립니다: wait_gone <이름> <글자> <최대 초>
wait_gone() {
  local start=$SECONDS
  while :; do
    snap "$1" 2
    if dump_ok "$1" && ! has "$OUT/$1.xml" "$2"; then return 0; fi
    [ $((SECONDS - start)) -ge "${3:-30}" ] && return 1
  done
}

# 화면에서 글자가 있는 곳을 찾아 누릅니다.
tap_text() {
  local xy
  xy=$(python3 - "$1" "$2" <<'PY'
import re, sys, xml.etree.ElementTree as ET
path, want = sys.argv[1], sys.argv[2]
try:
    nodes = list(ET.parse(path).getroot().iter('node'))
except Exception:
    sys.exit(1)
def center(n):
    m = [int(v) for v in re.findall(r'\d+', n.get('bounds', ''))]
    return None if len(m) != 4 else ((m[0] + m[2]) // 2, (m[1] + m[3]) // 2)
for exact in (True, False):
    for n in nodes:
        label = n.get('text') or n.get('content-desc') or ''
        if (label == want) if exact else (want in label):
            c = center(n)
            if c:
                print(c[0], c[1])
                sys.exit(0)
sys.exit(1)
PY
  ) || { fail "누를 곳을 못 찾음: $2"; return 1; }
  adb shell input tap $xy
}

post() { # post <태그> <제목> <내용>
  adb shell "cmd notification post -S bigtext -t '$2' '$1' '$3'" > /dev/null
}

echo "== 설치"
adb install -r "$APK" || exit 1
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS 2> /dev/null || true
adb shell cmd notification allow_listener "$PKG/$PKG.MoneyListener"
adb logcat -c

echo "== 1. 첫 화면"
adb shell am start -W -n "$ACT" --ez mj_test_consent true > /dev/null
wait_for 01-home "마음장부" 120
expect "$OUT/01-home.xml" "마음장부" "첫 화면이 열린다"

echo "== 2. 알림 감지"
post t1 "카카오페이" "홍길동님이 50,000원을 보냈어요."
post t2 "신한은행" "[Web발신] 신한 12/07 14:23 입금 100,000 잔액 1,234,567 김철수"
post t3 "토스" "이영희님에게 30,000원을 보냈어요"
post t4 "인증" "[Web발신] 인증번호 [123456]을 입력해 주세요. 50,000원"
post t5 "쇼핑" "(광고) 이번 주 100,000원 할인 쿠폰"
post t6 "배달" "주문하신 음식이 출발했어요. 결제금액 23,500원"
post t7 "친구" "내일 10시에 만나"
post t8 "신한은행" "[Web발신] 신한 12/07 09:00 입금 3,100,000 한빛상사 급여"
post t9 "카카오페이" "이자영님이 50,000원을 보냈어요."
sleep 4
adb shell run-as "$PKG" cat files/pending.json > "$OUT/pending-1.json" 2> /dev/null
expect "$OUT/pending-1.json" "홍길동" "카카오페이 송금 알림을 저장한다"
expect "$OUT/pending-1.json" "김철수" "은행 입금 문자를 저장한다"
expect "$OUT/pending-1.json" "이영희" "토스 송금 알림을 저장한다"
expect_not "$OUT/pending-1.json" "인증번호" "인증번호 알림은 버린다"
expect_not "$OUT/pending-1.json" "광고" "광고 알림은 버린다"
expect_not "$OUT/pending-1.json" "음식" "카드 결제 알림은 (기본 설정에서) 버린다"
expect_not "$OUT/pending-1.json" "만나" "돈과 관계없는 알림은 버린다"
expect_not "$OUT/pending-1.json" "한빛상사" "월급 입금 문자는 버린다"
expect "$OUT/pending-1.json" "이자영" "이름에 '이자'가 들어가도 송금 알림은 저장한다"
adb shell dumpsys notification --noredact > "$OUT/notifications-1.txt"
expect "$OUT/notifications-1.txt" "경조사비로 보이는 내역 4건" "찾은 내역을 알림으로 알려 준다"

echo "== 3. 알림에서 찾은 내역 저장"
adb shell am start -n "$ACT" --ez mj_open_inbox true > /dev/null
wait_for 02-inbox "4건 저장하기" 30
expect "$OUT/02-inbox.xml" "알림에서 찾은 내역" "알림 내역 확인 창이 열린다"
expect "$OUT/02-inbox.xml" "홍길동" "보낸 사람 이름을 읽는다"
tap_text "$OUT/02-inbox.xml" "4건 저장하기"
wait_gone 03-saved "알림에서 찾은 내역" 30
adb shell run-as "$PKG" cat files/pending.json > "$OUT/pending-2.json" 2> /dev/null
expect "$OUT/pending-2.json" "\[\]" "저장한 내역은 알림 목록에서 빠진다"
adb shell dumpsys notification --noredact > "$OUT/notifications-2.txt"
expect_not "$OUT/notifications-2.txt" "경조사비로 보이는 내역" "다 확인하면 알림이 사라진다"
expect "$OUT/03-saved.xml" "홍길동" "저장한 기록이 홈 화면에 보인다"
expect_not "$OUT/03-saved.xml" "확인할 입금" "저장하고 나면 홈의 '확인할 입금·송금' 카드가 사라진다"

echo "== 4. 다른 앱에서 공유받기"
adb shell "am start -n $ACT -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '박민수님이 100,000원을 보냈어요.'" > /dev/null
wait_for 04-share "1건 저장하기" 30
expect "$OUT/04-share.xml" "박민수" "공유받은 송금 글을 읽는다"
tap_text "$OUT/04-share.xml" "1건 저장하기"
wait_gone 05-share-saved "1건 저장하기" 30

echo "== 5. 뒤로 가기"
adb shell "am start -n $ACT -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '최지우님이 50,000원을 보냈어요.'" > /dev/null
wait_for 06-before-back "최지우" 30
expect "$OUT/06-before-back.xml" "최지우" "두 번째 공유 창이 열린다"
adb shell input keyevent KEYCODE_BACK
if wait_gone 07-after-back "최지우" 30; then pass "뒤로 가기로 창이 닫힌다"; else fail "뒤로 가기로 창이 닫힌다"; fi
adb shell dumpsys activity activities > "$OUT/activities.txt"
if grep -E "topResumedActivity|mResumedActivity" "$OUT/activities.txt" | grep -q "$PKG"; then
  pass "창을 닫아도 앱은 그대로 열려 있다"
else
  fail "창을 닫아도 앱은 그대로 열려 있다"
fi

echo "== 6. 앱을 껐다 켜도 기록이 남는다"
adb shell am force-stop "$PKG"
adb shell am start -W -n "$ACT" > /dev/null
wait_for 08-restart "박민수" 120
expect "$OUT/08-restart.xml" "박민수" "다시 켜도 기록이 남아 있다"

echo "== 로그"
adb logcat -d > "$OUT/logcat.txt"
adb logcat -d -b crash > "$OUT/crash.txt"
grep -E "MJWeb|MJListener" "$OUT/logcat.txt" > "$OUT/app-log.txt" || true
if grep -q "Process: $PKG" "$OUT/crash.txt"; then fail "앱이 멈추지 않는다 (crash.txt)"; else pass "앱이 멈추지 않는다"; fi
if grep -E "E MJWeb" "$OUT/logcat.txt" | grep -v "favicon" > "$OUT/js-errors.txt"; then
  fail "자바스크립트 오류가 없다 (js-errors.txt)"
else
  pass "자바스크립트 오류가 없다"
fi

echo
if [ "$FAIL" = 0 ]; then echo "모든 시험 통과"; else echo "실패한 시험이 있습니다"; fi
exit "$FAIL"
