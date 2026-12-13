/**
 * 성경읽기표 원본(scripts/reading-plans/*.txt)을 검증하고 Postgres 적재용 SQL로 뽑는다.
 *
 * 실행: npm run reading:build
 * 입력: scripts/reading-plans/sigwang-2027.txt, src/features/bible/data/*.json
 * 출력: ../migrations/2026-12-14_reading_plans_seed.sql
 *
 * ── 왜 검증이 본체인가 ─────────────────────────────────────────
 * 원본은 교회 PDF를 사람이 옮긴 것이다. 261일 × 4칼럼에서 숫자 하나가 틀려도 눈으로는
 * 찾기 어렵다. 그래서 읽기표가 스스로 지켜야 하는 성질을 전부 확인한다.
 *   1. 날짜가 2027년의 모든 평일과 정확히 일치한다.
 *   2. 칼럼마다 분량이 빈틈·겹침 없이 이어진다(앞 분량의 끝 다음 절이 다음 분량의 시작).
 *   3. ①②는 범위를 한 번, ③④는 두 번 돈다.
 *   4. 하루 절 수가 PDF가 밝힌 105~201절 안이다.
 * 하나라도 어긋나면 SQL을 쓰지 않고 멈춘다.
 *
 * ── 준비 챌린지 ────────────────────────────────────────────────
 * 2026년 12월의 평일 23일에 2027년 마지막 평일 23일(2027년 12월 전체)의 분량을 순서대로 옮긴다.
 * 본 읽기표를 시작하기 전에 화면과 흐름을 미리 써 보는 용도다. 실제로 읽기 시작한 날은 12/14지만
 * 12월 전체를 넣어 둔다 — 지난 날이 비어 있을 때 진행도가 어떻게 보이는지 확인하기 위해서다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "src/features/bible/data");
const SOURCE = join(ROOT, "scripts/reading-plans/sigwang-2027.txt");
const OUT = join(ROOT, "../migrations/2026-12-14_reading_plans_seed.sql");

/** 교회가 올린 읽기표 안내(노션). 참여 시트에서 링크로 연다. */
const GUIDE_URL = "https://general-blanket-3c4.notion.site/2027-43003006386b80b8ad14ea2d3cc54b6d";

/** 읽기표의 개역개정 약어 → books.json의 abbrev. */
const BOOK_CODES = {
  창: "gn", 출: "ex", 레: "lv", 민: "nm", 신: "dt", 수: "js", 삿: "jud", 룻: "rt", 삼상: "1sm", 삼하: "2sm",
  왕상: "1kgs", 왕하: "2kgs", 대상: "1ch", 대하: "2ch", 스: "ezr", 느: "ne", 에: "et",
  욥: "job", 시: "ps", 잠: "prv", 전: "ec", 아: "so", 사: "is", 렘: "jr", 애: "lm", 겔: "ez", 단: "dn",
  호: "ho", 욜: "jl", 암: "am", 옵: "ob", 욘: "jn", 미: "mi", 나: "na", 합: "hk", 습: "zp", 학: "hg", 슥: "zc", 말: "ml",
  마: "mt", 막: "mk", 눅: "lk", 요: "jo", 행: "act",
  롬: "rm", 고전: "1co", 고후: "2co", 갈: "gl", 엡: "eph", 빌: "ph", 골: "cl", 살전: "1ts", 살후: "2ts",
  딤전: "1tm", 딤후: "2tm", 딛: "tt", 몬: "phm", 히: "hb", 약: "jm", 벧전: "1pe", 벧후: "2pe",
  요일: "1jo", 요이: "2jo", 요삼: "3jo", 유: "jd", 계: "re",
};

/** 칼럼별 범위(첫 권~끝 권)와 1년에 도는 횟수. */
const TRACKS = [
  { title: "창조와 역사", range: "창세기~에스더", first: "gn", last: "et", rounds: 1 },
  { title: "선지서와 지혜서", range: "욥기~말라기", first: "job", last: "ml", rounds: 1 },
  { title: "복음서와 사도행전", range: "마태복음~사도행전", first: "mt", last: "act", rounds: 2 },
  { title: "서신서와 계시록", range: "로마서~요한계시록", first: "rm", last: "re", rounds: 2 },
];

const books = JSON.parse(readFileSync(join(DATA, "books.json"), "utf8"));
const bookByCode = new Map(books.map((book) => [book.abbrev, book]));
/** lastVerse[abbrev][장-1] = 그 장의 마지막 절 번호. */
const lastVerse = Object.fromEntries(books.map((book) => {
  const file = JSON.parse(readFileSync(join(DATA, `${book.abbrev}.json`), "utf8"));
  return [book.abbrev, file.chapters.map((verses) => {
    const last = verses[verses.length - 1];
    return last.endVerseNum ?? last.verseNum;
  })];
}));

function fail(message) {
  throw new Error(`읽기표 검증 실패: ${message}`);
}

/** `마 13:1-23`, `대상 5-6:30`, `시 78:40-79:13`, `욥 42·시 1-2` 같은 한 칸을 구간 목록으로 바꾼다. */
function parseCell(cell, where) {
  return cell.split("·").map((part) => {
    const match = part.trim().match(/^([가-힣]+)\s*(\d+)(?::(\d+))?(?:-(\d+)(?::(\d+))?)?$/);
    if (!match) fail(`${where}: '${part}'을 읽을 수 없다`);
    const [, name, c1, v1, third, v2] = match;
    const code = BOOK_CODES[name];
    if (!code) fail(`${where}: 모르는 약어 '${name}'`);
    const startChapter = Number(c1);
    let startVerse = v1 ? Number(v1) : null;
    let endChapter = startChapter;
    let endVerse = null;
    if (third && v2) { endChapter = Number(third); endVerse = Number(v2); }
    // `13:1-23`의 뒤 숫자는 절이고, `5-6`의 뒤 숫자는 장이다.
    else if (third && v1) endVerse = Number(third);
    else if (third) endChapter = Number(third);

    const total = bookByCode.get(code).totalChapters;
    if (startChapter < 1 || endChapter > total || endChapter < startChapter) fail(`${where}: '${part}'의 장이 범위를 벗어난다`);
    if (startVerse !== null && startVerse > lastVerse[code][startChapter - 1]) fail(`${where}: '${part}'의 시작 절이 없다`);
    if (endVerse !== null && endVerse > lastVerse[code][endChapter - 1]) fail(`${where}: '${part}'의 끝 절이 없다`);
    // 장의 처음·끝과 같으면 비워 둔다. 비어 있음 = 장 전체라는 뜻이 한 가지로만 적히게.
    if (startVerse === 1) startVerse = null;
    if (endVerse === lastVerse[code][endChapter - 1]) endVerse = null;
    return { book: code, startChapter, startVerse, endChapter, endVerse };
  });
}

function isoDate(year, month, day) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function weekdaysBetween(from, to) {
  const days = [];
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

function parseSource() {
  const days = [];
  let month = 0;
  for (const [index, raw] of readFileSync(SOURCE, "utf8").split("\n").entries()) {
    const line = raw.trim();
    const monthHeader = line.match(/^## (\d+)월$/);
    if (monthHeader) { month = Number(monthHeader[1]); continue; }
    if (!line || line.startsWith("#")) continue;
    const cells = line.split("|").map((cell) => cell.trim());
    if (cells.length !== 5 || !/^\d+$/.test(cells[0])) fail(`${index + 1}번째 줄 형식이 다르다: ${line}`);
    const date = isoDate(2027, month, Number(cells[0]));
    days.push({ date, tracks: cells.slice(1).map((cell, track) => parseCell(cell, `${date} ${track + 1}칼럼`)) });
  }
  return days;
}

function verseCount(passage) {
  let count = 0;
  for (let chapter = passage.startChapter; chapter <= passage.endChapter; chapter++) {
    const from = chapter === passage.startChapter ? passage.startVerse ?? 1 : 1;
    const to = chapter === passage.endChapter ? passage.endVerse ?? lastVerse[passage.book][chapter - 1] : lastVerse[passage.book][chapter - 1];
    count += to - from + 1;
  }
  return count;
}

function validate(days) {
  const expected = weekdaysBetween("2027-01-01", "2027-12-31");
  const actual = days.map((day) => day.date);
  if (actual.join() !== expected.join()) {
    const missing = expected.filter((date) => !actual.includes(date));
    const extra = actual.filter((date) => !expected.includes(date));
    fail(`날짜가 2027년 평일과 다르다. 빠짐: ${missing.join(", ") || "없음"} / 평일 아님·순서 틀림: ${extra.join(", ") || "없음"}`);
  }

  TRACKS.forEach((track, index) => {
    const first = bookByCode.get(track.first);
    const last = bookByCode.get(track.last);
    // 다음에 나와야 할 자리. 장 끝에서 끝났으면 verse는 1이다.
    let next = { order: first.order, chapter: 1, verse: 1 };
    let rounds = 0;
    for (const day of days) {
      for (const passage of day.tracks[index]) {
        const book = bookByCode.get(passage.book);
        const where = `${day.date} ${index + 1}칼럼 ${book.name} ${passage.startChapter}장`;
        if (next.order > last.order) { next = { order: first.order, chapter: 1, verse: 1 }; rounds++; }
        if (book.order !== next.order || passage.startChapter !== next.chapter || (passage.startVerse ?? 1) !== next.verse) {
          const want = books.find((b) => b.order === next.order);
          fail(`${where}: 앞 분량과 이어지지 않는다. ${want.name} ${next.chapter}:${next.verse}부터여야 한다`);
        }
        if (passage.endVerse !== null) next = { order: book.order, chapter: passage.endChapter, verse: passage.endVerse + 1 };
        else if (passage.endChapter < book.totalChapters) next = { order: book.order, chapter: passage.endChapter + 1, verse: 1 };
        else next = { order: book.order + 1, chapter: 1, verse: 1 };
      }
    }
    if (next.order !== last.order + 1 || next.chapter !== 1 || next.verse !== 1) fail(`${index + 1}칼럼이 ${last.name} 끝에서 끝나지 않는다`);
    if (rounds + 1 !== track.rounds) fail(`${index + 1}칼럼은 ${track.rounds}독이어야 하는데 ${rounds + 1}독이다`);
  });

  const counts = days.map((day) => day.tracks.flat().reduce((sum, passage) => sum + verseCount(passage), 0));
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  const average = Math.round(counts.reduce((a, b) => a + b, 0) / counts.length);
  if (min < 105 || max > 201) {
    const odd = days.filter((_, i) => counts[i] < 105 || counts[i] > 201).map((day) => day.date);
    fail(`하루 절 수가 PDF의 105~201절을 벗어난다(${min}~${max}): ${odd.join(", ")}`);
  }
  return { min, max, average };
}

const sqlValue = (value) => (value === null ? "NULL" : typeof value === "number" ? String(value) : `'${value.replaceAll("'", "''")}'`);

function planSql({ slug, title, description, guideUrl, days }) {
  const lines = [];
  const startsOn = days[0].date;
  const endsOn = days[days.length - 1].date;
  lines.push(
    `INSERT INTO reading_plans (slug, title, description, guide_url, starts_on, ends_on) VALUES (${[slug, title, description, guideUrl, startsOn, endsOn].map(sqlValue).join(", ")})`,
    "ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, guide_url = EXCLUDED.guide_url, starts_on = EXCLUDED.starts_on, ends_on = EXCLUDED.ends_on;",
    // 분량은 지우고 다시 넣는다. 참여·완료 기록은 읽기표 행에 달려 있어 건드리지 않는다.
    `DELETE FROM reading_plan_passages WHERE plan_id = (SELECT id FROM reading_plans WHERE slug = ${sqlValue(slug)});`,
    `DELETE FROM reading_plan_tracks WHERE plan_id = (SELECT id FROM reading_plans WHERE slug = ${sqlValue(slug)});`,
    "INSERT INTO reading_plan_tracks (plan_id, track, title, range_label)",
    `SELECT p.id, v.track, v.title, v.range_label FROM reading_plans p, (VALUES`,
    TRACKS.map((track, index) => `  (${index + 1}, ${sqlValue(track.title)}, ${sqlValue(track.range)})`).join(",\n"),
    `) AS v(track, title, range_label) WHERE p.slug = ${sqlValue(slug)};`,
    "INSERT INTO reading_plan_passages (plan_id, read_on, track, position, book, start_chapter, start_verse, end_chapter, end_verse)",
    "SELECT p.id, v.read_on::date, v.track, v.position, v.book, v.start_chapter, v.start_verse::int, v.end_chapter, v.end_verse::int FROM reading_plans p, (VALUES",
  );
  const rows = [];
  for (const day of days) {
    day.tracks.forEach((passages, track) => passages.forEach((passage, position) => {
      rows.push(`  (${[day.date, track + 1, position + 1, passage.book, passage.startChapter, passage.startVerse, passage.endChapter, passage.endVerse].map(sqlValue).join(", ")})`);
    }));
  }
  lines.push(rows.join(",\n"), `) AS v(read_on, track, position, book, start_chapter, start_verse, end_chapter, end_verse) WHERE p.slug = ${sqlValue(slug)};`);
  return lines.join("\n");
}

const days = parseSource();
const stats = validate(days);

const pilotDates = weekdaysBetween("2026-12-01", "2026-12-31");
const pilotSource = days.slice(-pilotDates.length);
const pilotDays = pilotDates.map((date, index) => ({ date, tracks: pilotSource[index].tracks }));

const sql = [
  "-- 생성 파일이다. 직접 고치지 않는다 — apps/frontend에서 `npm run reading:build`로 다시 만든다.",
  "-- 2026-12-14_reading_plans.sql 적용 후 실행. 여러 번 실행해도 참여·완료 기록은 유지된다.",
  "BEGIN;",
  planSql({
    slug: "sigwang-2027-prep",
    title: "[준비] 2026 12월 시광 성경읽기 챌린지",
    description: [
      "2027 시광 성경읽기표를 시작하기 전에 미리 연습해 보는 챌린지입니다.",
      "시광 성경읽기표는 하루에 네 부분(칼럼)을 읽습니다. 네 곳을 하나씩 찾아가며 읽기가 번거로워서, 만나에서는 그날 읽을 네 칼럼을 한 화면에 모아 차례로 보여 드립니다.",
      "12월의 평일 23일 동안, 2027년 읽기표의 마지막 평일 23일치(12월 분량)를 읽습니다. 다 읽은 날은 '다 읽었어요'로 기록하고, 같은 공동체에서 누가 읽었는지도 볼 수 있습니다.",
    ].join("\n\n"),
    guideUrl: GUIDE_URL,
    days: pilotDays,
  }),
  planSql({
    slug: "sigwang-2027",
    title: "2027 시광 성경읽기표",
    description: [
      "시광교회가 2027년에 함께 읽기로 한 성경읽기표입니다. 월~금 주 5일, 하루 네 부분(창조와 역사 · 선지서와 지혜서 · 복음서와 사도행전 · 서신서와 계시록)을 읽어 1년에 구약 1독과 신약 2독을 마칩니다. 토·일은 쉬고, 밀린 분량은 토요일에 채웁니다.",
      "읽기표는 교회에서 만들었습니다. 만나는 서로 다른 네 칼럼을 각각 찾아가며 읽는 번거로움을 덜기 위해, 그날 분량을 한 화면에 모아 보여 드립니다.",
    ].join("\n\n"),
    guideUrl: GUIDE_URL,
    days,
  }),
  "COMMIT;",
  "",
].join("\n\n");

writeFileSync(OUT, sql);
console.log(`읽기표 ${days.length}일 검증 통과 — 하루 ${stats.min}~${stats.max}절, 평균 ${stats.average}절`);
console.log(`준비 챌린지 ${pilotDays.length}일: ${pilotDays[0].date} ← ${pilotSource[0].date} … ${pilotDays.at(-1).date} ← ${pilotSource.at(-1).date}`);
console.log(`→ ${OUT}`);
