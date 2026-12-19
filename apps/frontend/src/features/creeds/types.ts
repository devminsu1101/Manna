/**
 * 신앙고백 문서의 데이터 모양. 지금은 하이델베르크 요리문답 하나다(scripts/build-heidelberg.mjs가 만든다).
 * 도르트 신조 · 웨스트민스터 신앙고백서가 들어오면 문서마다 모양이 달라 여기에 더한다.
 */

/** 한 줄. 글자 토막과 각주 번호가 섞여 있다. 예: `["비와 가뭄,", 3, " 풍년과 흉년,"]` */
export type CreedLine = { indent: 0 | 1; parts: (string | number)[] };

/** 증거 구절 한 조각. 이 앱의 성경 주소로 갈 수 있으면 ref가 있다. */
export type ProofItem = {
  /** 앞 조각과의 구분자. `""` · `"; "` · `","` */
  sep: string;
  /** 원문에 보이는 글자 그대로. 예: `23:7` */
  label: string;
  ref?: {
    book: string;
    chapter: number;
    verseStart: number;
    verseEnd: number;
    /** 장을 넘는 범위의 끝(사 52:13–53:12). 링크는 첫 장으로 간다. */
    through?: { chapter: number; verse: number };
  };
};

/** 각주 하나. phrase는 이 각주가 받치는 답의 대목이다. 지금 화면은 증거 구절을 내지 않는다(데이터만 둔다). */
export type Proof = { mark: number; phrase: string; items: ProofItem[] };

export type CatechismQuestion = {
  num: number;
  lordsDay: number;
  question: CreedLine[];
  answer: CreedLine[];
  proofs: Proof[];
};

export type Catechism = {
  slug: string;
  title: string;
  source: { url: string; note: string };
  parts: { title: string; fromLordsDay: number }[];
  lordsDays: { num: number; title: string; questions: number[] }[];
  questions: CatechismQuestion[];
};
