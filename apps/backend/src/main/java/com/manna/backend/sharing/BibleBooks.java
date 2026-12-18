package com.manna.backend.sharing;

import java.util.Map;

/**
 * 나눔 딱지가 가리킬 수 있는 권과 그 장 수. 프론트 `features/bible/data/books.json`과 같은 권 코드다.
 *
 * 성경 본문은 프론트가 들고 있고 서버 DB의 books 테이블은 비어 있을 수 있어, 권 코드와 장 수만
 * 여기 옮겨 둔다. 개역개정 66권은 바뀌지 않는다. 절 수는 두지 않는다 — 장마다 달라 표가 커지고,
 * 없는 절을 가리켜도 화면이 그 장으로 갈 뿐 깨지지 않는다.
 */
final class BibleBooks {

    private BibleBooks() {}

    /** 한 장의 가장 큰 절 번호(시편 119편). 절 번호의 상한 검사에 쓴다. */
    static final int MAX_VERSE = 176;

    static final Map<String, Integer> CHAPTERS = Map.ofEntries(
        Map.entry("gn", 50), Map.entry("ex", 40), Map.entry("lv", 27), Map.entry("nm", 36), Map.entry("dt", 34), Map.entry("js", 24),
        Map.entry("jud", 21), Map.entry("rt", 4), Map.entry("1sm", 31), Map.entry("2sm", 24), Map.entry("1kgs", 22), Map.entry("2kgs", 25),
        Map.entry("1ch", 29), Map.entry("2ch", 36), Map.entry("ezr", 10), Map.entry("ne", 13), Map.entry("et", 10), Map.entry("job", 42),
        Map.entry("ps", 150), Map.entry("prv", 31), Map.entry("ec", 12), Map.entry("so", 8), Map.entry("is", 66), Map.entry("jr", 52),
        Map.entry("lm", 5), Map.entry("ez", 48), Map.entry("dn", 12), Map.entry("ho", 14), Map.entry("jl", 3), Map.entry("am", 9),
        Map.entry("ob", 1), Map.entry("jn", 4), Map.entry("mi", 7), Map.entry("na", 3), Map.entry("hk", 3), Map.entry("zp", 3),
        Map.entry("hg", 2), Map.entry("zc", 14), Map.entry("ml", 4), Map.entry("mt", 28), Map.entry("mk", 16), Map.entry("lk", 24),
        Map.entry("jo", 21), Map.entry("act", 28), Map.entry("rm", 16), Map.entry("1co", 16), Map.entry("2co", 13), Map.entry("gl", 6),
        Map.entry("eph", 6), Map.entry("ph", 4), Map.entry("cl", 4), Map.entry("1ts", 5), Map.entry("2ts", 3), Map.entry("1tm", 6),
        Map.entry("2tm", 4), Map.entry("tt", 3), Map.entry("phm", 1), Map.entry("hb", 13), Map.entry("jm", 5), Map.entry("1pe", 5),
        Map.entry("2pe", 3), Map.entry("1jo", 5), Map.entry("2jo", 1), Map.entry("3jo", 1), Map.entry("jd", 1), Map.entry("re", 22));
}
