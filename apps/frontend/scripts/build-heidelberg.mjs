/**
 * 하이델베르크 요리문답(한국어)을 받아 앱이 쓰는 JSON으로 바꾼다.
 *
 * 실행: npm run creeds:build
 * 입력: https://www.heidelberg-catechism.com/ko/lords-days/{1..52}.html
 *       받은 페이지는 data/raw/heidelberg/ld{N}.html에 두고, 있으면 다시 받지 않는다(--refresh로 새로 받는다).
 * 출력: src/features/creeds/data/heidelberg.json        (본문 전체 — 서버에서만 읽는다)
 *       src/features/creeds/data/heidelberg-index.json  (주일 → 문 번호 — 고르기 시트가 클라이언트에서 쓴다)
 *
 * ⚠️ 이 번역은 사이트가 "모든 저작권 보호"라고 밝히고 번역자를 적지 않는다. 이용 허락은 따로 받는 중이다
 *    (docs/07_HISTORY.md 2026-12-19). 공개 배포 전에 확인한다.
 *
 * ── 페이지 구조 ──────────────────────────────────────────────────
 * `table.question-and-answer` 하나가 한 문이다. 세 줄로 되어 있다.
 *   1줄: td.number("12.") · '질문' · <h2><div>줄</div>…</h2>
 *   2줄: '답' · <div>줄</div>… — 줄 앞의 &nbsp;가 들여쓰기, <sup>n</sup>이 각주 표시다.
 *   3줄: td.ld-footnotes — "<sup>1</sup> 창 2:17; 출 20:5; 23:7.<br /><sup>2</sup> …" (가끔 <p>로 한 번 더 싼다)
 * 부(1~3부) 제목은 옆 목록의 `div.toggler`, 그 아래 주일 링크로 어느 주일이 어느 부인지 안다.
 *
 * ── 증거 구절 ────────────────────────────────────────────────────
 * 책 이름이 없는 조각은 앞 조각의 책을 잇는다("출 20:5; 23:7"). 쉼표 뒤의 절만 있는 조각은
 * 앞 조각의 장을 잇는다("롬 5:12,18-19"). "창 3장"은 그 장 전체다. 장이 하나뿐인 책은 절만 쓴다("유 23").
 * 장을 넘는 범위("사 52:13-53:12", "레 1-7장")는 첫 장으로 링크하고 through에 끝을 적는다 —
 * 앱의 구절 주소(?v=)는 한 장 안의 범위만 담는다.
 * 조각마다 보이는 글자(label)를 그대로 남겨 화면이 원문 모양 그대로 링크를 건다.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { BOOKS } from "./bible-books.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(ROOT, "data/raw/heidelberg");
const BIBLE = join(ROOT, "src/features/bible/data");
const OUT_DIR = join(ROOT, "src/features/creeds/data");
const OUT = join(OUT_DIR, "heidelberg.json");
const INDEX_OUT = join(OUT_DIR, "heidelberg-index.json");

const BASE = "https://www.heidelberg-catechism.com/ko/lords-days";
const LORDS_DAYS = 52;
const QUESTIONS = 129;
const REFRESH = process.argv.includes("--refresh");

const BOOK_BY_KEY = new Map(BOOKS.map((b) => [b.key, b]));
/** 긴 약어부터 맞춰 본다 — "요일"이 "요"로 먼저 잡히면 안 된다. */
const BOOK_KEYS = [...BOOK_BY_KEY.keys()].sort((a, b) => b.length - a.length);

/**
 * 원본의 손댄 자리. 각주 표시가 <sup> 없이 숫자로만 붙은 곳과, 잘려 끝난 각주 한 곳이다.
 * 고친 문자열이 원본에 정확히 한 번 있어야 한다 — 사이트가 바뀌면 여기서 멈춘다.
 * 35문은 답에 각주 표시가 다섯인데 각주는 넷이다. 원본에 없는 각주를 지어내지 않고 그대로 둔다.
 */
const SOURCE_FIXES = {
  6: [["10:43; 롬</div>", "10:43</div>"]], // 19문 각주 3이 책 이름만 남기고 잘렸다
  32: [
    ["감사하고1</div>", "감사하고<sup>1</sup></div>"], // 86문
    ["위함이며,2</div>", "위함이며,<sup>2</sup></div>"],
    ["얻고,3</div>", "얻고,<sup>3</sup></div>"],
  ],
  34: [
    ["복종하고<sup>,7</sup>", "복종하고,<sup>7</sup>"], // 94문
    ["경외하며10<br", "경외하며<sup>10</sup><br"],
  ],
  49: [["천사들처럼4</div>", "천사들처럼<sup>4</sup></div>"]], // 124문
};

function applyFixes(html, num) {
  for (const [from, to] of SOURCE_FIXES[num] ?? []) {
    if (html.split(from).length !== 2) throw new Error(`${num}주일 원본 고침 자리를 찾지 못했다: ${from}`);
    html = html.replace(from, to);
  }
  return html;
}

const warnings = [];
const warn = (message) => warnings.push(message);

// ── 받기 ─────────────────────────────────────────────────────────

async function page(num) {
  const file = join(CACHE, `ld${num}.html`);
  if (!REFRESH && existsSync(file)) return readFileSync(file, "utf8");
  const res = await fetch(`${BASE}/${num}.html`, { headers: { "User-Agent": "manna-catechism-build" } });
  if (!res.ok) throw new Error(`${num}주일 페이지를 받지 못했다: HTTP ${res.status}`);
  const html = await res.text();
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, html);
  await new Promise((resolve) => setTimeout(resolve, 1000)); // 남의 서버다. 천천히 받는다.
  return html;
}

// ── HTML 조각 다루기 ─────────────────────────────────────────────

function decode(text) {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&ldquo;/g, "“")
    .replace(/&rdquo;/g, "”")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

/** <div>…</div>(안의 <br>도 줄바꿈) 덩어리를 줄로 나눈다. 빈 줄은 버린다. */
function splitLines(html) {
  return html
    .replace(/<\/?h2>|<\/?p[^>]*>|<\/?span[^>]*>/g, "")
    .split(/<\/div>|<br\s*\/?>/)
    .map((line) => line.replace(/<div[^>]*>/g, ""))
    .filter((line) => decode(line.replace(/<[^>]+>/g, "")).trim() !== "");
}

/**
 * 한 줄 → { indent, parts }. parts는 글자 토막과 각주 번호가 섞인 배열이다.
 * 예: ["그리하여 잎새와 풀, 비와 가뭄,", 3, " 풍년과 흉년,"]
 * 들여쓰기는 원문의 &nbsp; 다섯 개 안팎이 한 단계다. 단계는 하나뿐이라 있다/없다만 남긴다.
 */
function parseLine(html) {
  const lead = /^(?:\s|&nbsp;)+/.exec(html)?.[0] ?? "";
  const indent = /&nbsp;/.test(lead) ? 1 : 0;
  const parts = [];
  for (const piece of html.slice(lead.length).split(/(<sup>\s*\d+\s*<\/sup>)/)) {
    const mark = /^<sup>\s*(\d+)\s*<\/sup>$/.exec(piece);
    if (mark) {
      parts.push(Number(mark[1]));
      continue;
    }
    const text = decode(piece.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ");
    if (text !== "") parts.push(text);
  }
  // 줄 끝 공백만 턴다. 각주 뒤의 " 풍년과"처럼 토막 앞 공백은 문장의 일부다.
  const last = parts.length - 1;
  if (typeof parts[last] === "string") parts[last] = parts[last].trimEnd();
  if (parts.length > 0 && typeof parts[0] === "string") parts[0] = parts[0].trimStart();
  return { indent, parts: parts.filter((part) => part !== "") };
}

// ── 증거 구절 ────────────────────────────────────────────────────

const bibleCache = new Map();
function chapterLength(abbrev, chapter) {
  if (!bibleCache.has(abbrev)) bibleCache.set(abbrev, JSON.parse(readFileSync(join(BIBLE, `${abbrev}.json`), "utf8")));
  const verses = bibleCache.get(abbrev).chapters[chapter - 1];
  if (!verses) return null;
  return Math.max(...verses.map((v) => v.endVerseNum ?? v.verseNum));
}

/**
 * "창 2:17; 출 20:5; 23:7" → [{ sep, label, ref }]
 * sep은 이 조각 앞의 구분자("" · "; " · ","), label은 원문에 보이는 글자 그대로다.
 * 읽지 못한 조각은 ref 없이 label만 남기고 경고한다 — 화면은 링크 없이 글자만 보여 준다.
 */
function parseProof(raw, where) {
  const items = [];
  let book = null;
  let chapter = null;
  // "롬 1:3. 빌 2:7"처럼 마침표로 이은 곳이 한 군데 있다. 책 이름 앞의 마침표는 쌍반점으로 본다.
  const tokens = raw.replace(/\.\s+(?=\D)/g, "; ").split(/(;\s*|,\s*)/);
  let sep = "";
  for (const token of tokens) {
    if (/^[;,]\s*$/.test(token)) {
      sep = token.startsWith(";") ? "; " : ",";
      continue;
    }
    const label = token.trim().replace(/\.$/, "");
    if (label === "") continue;
    const ref = parseRef(label, sep === ",", { book, chapter });
    if (ref) {
      book = ref.book;
      chapter = ref.chapter;
      items.push({ sep, label, ref: ref.value });
    } else {
      warn(`${where}: 읽지 못한 증거 구절 "${label}" (전체: ${raw})`);
      items.push({ sep, label });
    }
    sep = "";
  }
  return items;
}

/** 조각 하나. afterComma면 "18-19"처럼 장 없이 절만 와도 된다. */
function parseRef(label, afterComma, prev) {
  let rest = label;
  let book = prev.book;
  const key = BOOK_KEYS.find((k) => rest.startsWith(k) && /^[\s\d]/.test(rest.slice(k.length)));
  if (key) {
    book = BOOK_BY_KEY.get(key).abbrev;
    rest = rest.slice(key.length).trim();
  }
  if (!book) return null;

  const make = (chapter, verseStart, verseEnd) => {
    const length = chapterLength(book, chapter);
    if (length === null) return null;
    const end = verseEnd ?? length;
    if (verseStart < 1 || end < verseStart || end > length) return null;
    return { book, chapter, value: { book, chapter, verseStart, verseEnd: end } };
  };
  /** 장을 넘는 범위. 첫 장의 시작 절부터 그 장 끝까지를 링크로, 끝 자리는 through로. */
  const across = (chapter, verseStart, endChapter, endVerse) => {
    const head = make(chapter, verseStart, null);
    const tail = endVerse === null ? chapterLength(book, endChapter) : endVerse;
    if (!head || endChapter <= chapter || !tail || tail > chapterLength(book, endChapter)) return null;
    head.value.through = { chapter: endChapter, verse: tail };
    return { ...head, chapter: endChapter };
  };
  const singleChapter = book !== null && chapterLength(book, 2) === null;

  let m;
  if ((m = /^(\d+)장$/.exec(rest))) return make(Number(m[1]), 1, null);
  if ((m = /^(\d+)-(\d+)장$/.exec(rest))) return across(Number(m[1]), 1, Number(m[2]), null);
  if ((m = /^(\d+):(\d+)-(\d+):(\d+)$/.exec(rest))) {
    return across(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]));
  }
  if (key && singleChapter && (m = /^(\d+)(?:-(\d+))?$/.exec(rest))) {
    return make(1, Number(m[1]), m[2] ? Number(m[2]) : Number(m[1]));
  }
  if ((m = /^(\d+):(\d+)(?:-(\d+))?$/.exec(rest))) {
    return make(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : Number(m[2]));
  }
  if (afterComma && !key && prev.chapter && (m = /^(\d+)(?:-(\d+))?$/.exec(rest))) {
    return make(prev.chapter, Number(m[1]), m[2] ? Number(m[2]) : Number(m[1]));
  }
  return null;
}

/** 각주 칸 → [{ mark, items }] */
function parseFootnotes(html, where) {
  const body = html.replace(/<\/?(?:div|p|span)[^>]*>/g, "");
  const out = [];
  for (const m of body.matchAll(/<sup>\s*(\d+)\s*<\/sup>([\s\S]*?)(?=<sup>|$)/g)) {
    const raw = decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().replace(/\.$/, "");
    out.push({ mark: Number(m[1]), items: parseProof(raw, `${where} 각주 ${m[1]}`) });
  }
  return out;
}

// ── 한 주일 ──────────────────────────────────────────────────────

function parseLordsDay(source, num) {
  // <sup>1&nbsp;</sup>처럼 각주 표시 안에 공백이 낀 곳이 있다(22문).
  const html = applyFixes(source, num).replace(/<sup>(?:\s|&nbsp;)*(\d+)(?:\s|&nbsp;)*<\/sup>/g, "<sup>$1</sup>");
  const title = /<h1>([^<]+)<\/h1>/.exec(html)?.[1]?.trim();
  if (title !== `제${num}주일`) throw new Error(`${num}주일 페이지의 제목이 이상하다: ${title}`);

  const questions = [];
  for (const [, table] of html.matchAll(/<table class="question-and-answer">([\s\S]*?)<\/table>/g)) {
    const rows = [...table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => r[1]);
    if (rows.length !== 3) throw new Error(`${num}주일: 문답 표가 3줄이 아니다`);
    const qnum = Number(/class="number">\s*(\d+)\./.exec(rows[0])?.[1]);
    const where = `${qnum}문`;
    const question = /<h2>([\s\S]*?)<\/h2>/.exec(rows[0])?.[1];
    const answer = /<td nowrap="nowrap">답<\/td>\s*<td>([\s\S]*)<\/td>\s*$/.exec(rows[1].trim() + "\n")?.[1];
    const notes = /<td class="ld-footnotes">([\s\S]*?)<\/td>/.exec(rows[2])?.[1];
    if (!qnum || question === undefined || answer === undefined || notes === undefined) {
      throw new Error(`${num}주일: 문답 표를 읽지 못했다`);
    }

    const questionLines = splitLines(question).map(parseLine);
    const answerLines = splitLines(answer).map(parseLine);
    if (qnum === CREED_QUESTION) stripCreedNumbers(answerLines);
    const proofs = parseFootnotes(notes, where);

    // 찍힌 각주 표시와 각주 목록이 짝이 맞는지 본다. 질문에 찍힌 각주도 있다(18문 등).
    const marks = [...questionLines, ...answerLines].flatMap((line) => line.parts.filter((p) => typeof p === "number"));
    const listed = proofs.map((p) => p.mark);
    if (marks.join() !== listed.join()) {
      warn(`${where}: 답의 각주 표시 [${marks}]와 각주 목록 [${listed}]이 다르다`);
    }

    // 각주마다 그 각주가 받치는 대목을 붙인다 — 화면은 본문에 각주 번호를 찍지 않고(사용자 결정),
    // 증거 구절 목록에서 번호 대신 이 대목을 보여 준다.
    const phrases = phrasesByMark(questionLines, answerLines);
    for (const proof of proofs) {
      proof.phrase = phrases.get(proof.mark) ?? "";
      if (!proof.phrase) warn(`${where} 각주 ${proof.mark}: 받치는 대목을 찾지 못했다`);
    }

    questions.push({
      num: qnum,
      lordsDay: num,
      question: questionLines,
      answer: answerLines,
      proofs,
    });
  }
  return questions;
}

/**
 * 각주 번호 → 그 앞 대목. 앞 각주(또는 질문 · 답의 처음)부터 그 각주까지의 글자다.
 * 12문 답: 1 → "하나님께서는 자신의 의(義)가 만족되기를 원하십니다."
 * 질문과 답은 따로 센다 — 답의 첫 대목에 질문 끝이 딸려 오지 않게.
 */
function phrasesByMark(...blocks) {
  const out = new Map();
  for (const lines of blocks) {
    let buffer = "";
    for (const line of lines) {
      buffer += " ";
      for (const part of line.parts) {
        if (typeof part === "number") {
          out.set(part, buffer.replace(/\s+/g, " ").trim());
          buffer = "";
        } else {
          buffer += part;
        }
      }
    }
  }
  return out;
}

/**
 * 23문의 답은 사도신경 전문이다. 원본은 줄 앞에 3부(I · II · III)와 12조항(1. ~ 12.) 번호를 붙였다.
 * 줄을 끊어 보여 줄 때의 표시라, 한 문단으로 흘리는 화면에서는 문장 사이에 숫자만 끼어 뺀다(사용자 결정).
 * 번호가 열두 개가 아니면 원본이 바뀐 것이니 멈춘다.
 */
const CREED_QUESTION = 23;
function stripCreedNumbers(lines) {
  let stripped = 0;
  for (const line of lines) {
    if (typeof line.parts[0] !== "string") continue;
    const next = line.parts[0].replace(/^(?:[IVX]+\.\s*)?\d{1,2}\.\s*/, "");
    if (next !== line.parts[0]) stripped++;
    line.parts[0] = next;
  }
  if (stripped !== 12) throw new Error(`23문 사도신경의 조항 번호가 ${stripped}개다(12개여야 한다)`);
}

/** 옆 목록의 부 제목과 그 아래 첫 주일. */
function parseParts(html) {
  const parts = [];
  for (const m of html.matchAll(/<div class="toggler[^"]*">([^<]+)<\/div>\s*<div class="list[^"]*">([\s\S]*?)<\/div>/g)) {
    const first = Number(/href="(\d+)\.html"/.exec(m[2])?.[1]);
    parts.push({ title: decode(m[1]).replace(/\s+/g, " ").trim(), fromLordsDay: first });
  }
  return parts;
}

// ── 조립 ─────────────────────────────────────────────────────────

const lordsDays = [];
const questions = [];
let parts = [];
for (let num = 1; num <= LORDS_DAYS; num++) {
  const html = await page(num);
  if (num === 1) parts = parseParts(html);
  const qs = parseLordsDay(html, num);
  if (qs.length === 0) throw new Error(`${num}주일에 문답이 없다`);
  lordsDays.push({ num, title: `제${num}주일`, questions: qs.map((q) => q.num) });
  questions.push(...qs);
}

// 검증: 문 번호는 1..129가 빠짐없이 차례대로다. 부는 세 개, 1주일에서 시작한다.
questions.forEach((q, i) => {
  if (q.num !== i + 1) throw new Error(`문 번호가 어긋난다: ${i + 1}번째가 ${q.num}문이다`);
  if (q.question.length === 0 || q.answer.length === 0) throw new Error(`${q.num}문의 질문이나 답이 비었다`);
});
if (questions.length !== QUESTIONS) throw new Error(`문답이 ${questions.length}개다(${QUESTIONS}개여야 한다)`);
if (parts.length !== 3 || parts[0].fromLordsDay !== 1) throw new Error(`부 목록이 이상하다: ${JSON.stringify(parts)}`);

const doc = {
  slug: "heidelberg",
  title: "하이델베르크 요리문답",
  source: {
    url: "https://www.heidelberg-catechism.com/ko/",
    note: "한국어 번역. 이용 허락 확인 중(docs/07_HISTORY.md 2026-12-19).",
  },
  parts,
  lordsDays,
  questions,
};

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT, JSON.stringify(doc));
writeFileSync(INDEX_OUT, JSON.stringify(lordsDays.map(({ num, questions: nums }) => ({ num, questions: nums }))));

const refCount = questions.reduce((n, q) => n + q.proofs.reduce((m, p) => m + p.items.filter((i) => i.ref).length, 0), 0);
console.log(`${lordsDays.length}주일 · ${questions.length}문 · 증거 구절 ${refCount}개 → ${OUT}`);
if (warnings.length > 0) {
  console.warn(`\n경고 ${warnings.length}개:`);
  for (const w of warnings) console.warn(`  - ${w}`);
}
