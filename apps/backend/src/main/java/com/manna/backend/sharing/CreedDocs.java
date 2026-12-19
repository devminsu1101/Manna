package com.manna.backend.sharing;

import java.util.Map;

/**
 * 나눔 딱지가 가리킬 수 있는 신앙고백 문서와 그 문 수. 프론트 `features/creeds/docs.ts`와 같은 slug다.
 * 본문은 프론트가 들고 있어 서버는 범위 검사에 쓸 문 수만 안다.
 */
final class CreedDocs {

    private CreedDocs() {}

    static final Map<String, Integer> QUESTIONS = Map.of("heidelberg", 129);
}
