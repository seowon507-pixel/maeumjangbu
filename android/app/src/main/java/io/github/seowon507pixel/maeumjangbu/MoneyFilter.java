package io.github.seowon507pixel.maeumjangbu;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 알림 한 건이 경조사비일 수 있는 입금·송금(또는 카드 결제) 알림인지 내용만 보고 고릅니다.
 * 고른 알림만 저장하고 나머지는 바로 버립니다. 자세한 읽기(보낸 사람·날짜)는 웹 화면의 js/money.js 가 합니다.
 */
final class MoneyFilter {
    /** 인증번호·광고·취소·송금 요청 알림은 건너뜁니다. (js/money.js 의 SKIP 과 같은 규칙) */
    private static final Pattern SKIP = Pattern.compile(
            "인증\\s*번호|OTP|비밀\\s*번호|\\(광고\\)|(?:승인|결제|송금|입금|출금|이체)\\s*취소"
                    + "|취소\\s*(?:승인|완료|되었|됐|처리)|요청했|요청이|정산\\s*요청|청구",
            Pattern.CASE_INSENSITIVE);
    private static final String NUM = "\\d{1,3}(?:,\\d{3})+|\\d+";
    /** 잔액·누적 금액은 거래 금액이 아니므로 먼저 지웁니다. */
    private static final Pattern BALANCE = Pattern.compile(
            "(?:잔액|잔고|누적|잔여|사용\\s*가능|이용\\s*가능|한도|총\\s*결제|포인트|적립)\\s*(?:금액)?\\s*[:：]?\\s*-?(?:"
                    + NUM + ")\\s*원?");
    private static final Pattern WON = Pattern.compile("(" + NUM + ")\\s*원");
    private static final Pattern MAN_WON = Pattern.compile("(\\d+(?:\\.\\d+)?)\\s*만\\s*원");
    private static final Pattern BARE = Pattern.compile(
            "(?:입금|출금|이체|송금|승인|결제)\\s*[:：]?\\s*(\\d{1,3}(?:,\\d{3})+|\\d{4,})(?![\\d:/])");
    private static final Pattern MONEY_WORDS = Pattern.compile(
            "입금|받았|받으셨|들어왔|수취|출금|이체|송금|보냈|보내셨|보내드렸");
    private static final Pattern CARD_WORDS = Pattern.compile("승인|일시불|할부|결제|체크카드|신용카드");
    /**
     * 월급·이자·요금처럼 경조사비가 아닌 거래. (js/money.js 의 NOT_GIFT 와 같은 규칙)
     * '이자'는 뒤에 한글이 바로 이어지면(이자영 같은 이름) 빼지 않습니다.
     */
    private static final Pattern NOT_GIFT = Pattern.compile(
            "급여|월급|상여|성과급|이자(?:지급|입금|수입)?(?![가-힣])|환급|카드\\s*대금|보험료|관리비|공과금|요금|대출|월세"
                    + "|자동\\s*이체|정기\\s*이체");

    private MoneyFilter() {
    }

    static boolean keep(String title, String text, boolean cards) {
        String full = title + "\n" + text;
        if (SKIP.matcher(full).find()) return false;
        String plain = BALANCE.matcher(full).replaceAll(" ");
        if (NOT_GIFT.matcher(plain).find()) return false;
        long amount = firstAmount(plain);
        if (amount < 10000 || amount > 10_000_000) return false;
        if (MONEY_WORDS.matcher(plain).find()) return amount % 10000 == 0; // 경조사비는 대개 만 원 단위
        return cards && CARD_WORDS.matcher(plain).find();
    }

    /** 글에서 가장 먼저 나오는 금액(원). 없으면 0 */
    static long firstAmount(String s) {
        int bestAt = Integer.MAX_VALUE;
        long best = 0;
        Matcher m = WON.matcher(s);
        while (m.find()) {
            long v = digits(m.group(1));
            if (m.start() < bestAt && v >= 1000 && v <= 1_000_000_000L) { bestAt = m.start(); best = v; break; }
        }
        m = MAN_WON.matcher(s);
        while (m.find()) {
            long v = Math.round(Double.parseDouble(m.group(1)) * 10000);
            if (m.start() < bestAt && v >= 1000 && v <= 1_000_000_000L) { bestAt = m.start(); best = v; break; }
        }
        m = BARE.matcher(s);
        while (m.find()) {
            long v = digits(m.group(1));
            if (m.start() < bestAt && v >= 1000 && v <= 1_000_000_000L) { bestAt = m.start(); best = v; break; }
        }
        return best;
    }

    private static long digits(String s) {
        String d = s.replace(",", "");
        if (d.length() > 12) return 0;
        try {
            return Long.parseLong(d);
        } catch (NumberFormatException e) {
            return 0;
        }
    }
}
