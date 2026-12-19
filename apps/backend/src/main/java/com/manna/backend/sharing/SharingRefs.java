package com.manna.backend.sharing;

import com.manna.backend.common.ApiException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * 나눔 딱지(sharing_refs). 나눔 끝에 붙는 참고 목록이고, 화면은 딱지를 눌러 그 자리로 간다.
 *
 * <p>엔티티 없이 JDBC로 다룬다 — 글마다 통째로 바꾸는 작은 목록이고, 읽기 챌린지 쪽과 같은 방식이다.
 * 딱지는 세 종류다. {@code bible}은 한 장 안의 절 범위, {@code reading_day}는 읽기 챌린지의 하루,
 * {@code catechism}은 신앙고백 문서의 문 범위(하이델베르크 요리문답 12–15문).
 */
@Component
public class SharingRefs {

    public static final String BIBLE = "bible";
    public static final String READING_DAY = "reading_day";
    public static final String CATECHISM = "catechism";
    public static final int MAX = 10;

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;

    public SharingRefs(JdbcTemplate jdbc, NamedParameterJdbcTemplate named) {
        this.jdbc = jdbc;
        this.named = named;
    }

    /** 요청 한 줄. kind에 따라 넷(bible) · 둘(reading_day) · 셋(catechism)만 쓴다. */
    public record Input(
            String kind, String book, Integer chapter, Integer verseStart, Integer verseEnd,
            String plan, String date, String doc, Integer questionStart, Integer questionEnd) {}

    /** 응답 한 줄. planTitle은 reading_day 딱지의 이름표("시광 성경읽기")다. */
    public record Ref(
            String kind, String book, Integer chapter, Integer verseStart, Integer verseEnd,
            String plan, String date, String planTitle, String doc, Integer questionStart, Integer questionEnd) {}

    /** 받은 목록을 검사한다. 빈 목록은 딱지 없음이다. 틀린 줄이 하나라도 있으면 400. */
    public List<Input> validate(List<Input> refs) {
        if (refs.size() > MAX) {
            throw ApiException.badRequest("말씀은 " + MAX + "개까지 붙일 수 있어요.");
        }
        List<Input> out = new ArrayList<>();
        for (Input ref : refs) {
            if (ref == null) throw badRef();
            if (BIBLE.equals(ref.kind())) {
                Integer chapters = ref.book() == null ? null : BibleBooks.CHAPTERS.get(ref.book());
                Integer start = ref.verseStart();
                Integer end = ref.verseEnd() == null ? start : ref.verseEnd();
                if (chapters == null || ref.chapter() == null || ref.chapter() < 1 || ref.chapter() > chapters
                        || start == null || start < 1 || end < start || end > BibleBooks.MAX_VERSE) {
                    throw badRef();
                }
                out.add(new Input(BIBLE, ref.book(), ref.chapter(), start, end, null, null, null, null, null));
            } else if (READING_DAY.equals(ref.kind())) {
                LocalDate date = parseDate(ref.date());
                // 읽는 날이어야 한다 — 행이 있는 날짜가 곧 읽는 날이다(주말은 없다).
                Boolean day = ref.plan() == null ? false : jdbc.queryForObject(
                    "SELECT EXISTS (SELECT 1 FROM reading_plan_passages p JOIN reading_plans r ON r.id = p.plan_id"
                        + " WHERE r.slug = ? AND p.read_on = ?)",
                    Boolean.class, ref.plan(), date);
                if (!Boolean.TRUE.equals(day)) throw badRef();
                out.add(new Input(READING_DAY, null, null, null, null, ref.plan(), date.toString(), null, null, null));
            } else if (CATECHISM.equals(ref.kind())) {
                Integer count = ref.doc() == null ? null : CreedDocs.QUESTIONS.get(ref.doc());
                Integer start = ref.questionStart();
                Integer end = ref.questionEnd() == null ? start : ref.questionEnd();
                if (count == null || start == null || start < 1 || end < start || end > count) throw badRef();
                out.add(new Input(CATECHISM, null, null, null, null, null, null, ref.doc(), start, end));
            } else {
                throw badRef();
            }
        }
        return out;
    }

    /** 이 글의 딱지를 통째로 바꾼다. validate를 거친 목록만 넘긴다. */
    public void replace(Integer sharingId, List<Input> refs) {
        jdbc.update("DELETE FROM sharing_refs WHERE sharing_id = ?", sharingId);
        for (int i = 0; i < refs.size(); i++) {
            Input r = refs.get(i);
            jdbc.update(
                "INSERT INTO sharing_refs (sharing_id, position, kind, book, chapter, verse_start, verse_end, plan_slug, read_on,"
                    + " doc, question_start, question_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                sharingId, i, r.kind(), r.book(), r.chapter(), r.verseStart(), r.verseEnd(), r.plan(),
                r.date() == null ? null : LocalDate.parse(r.date()), r.doc(), r.questionStart(), r.questionEnd());
        }
    }

    /** 여러 글의 딱지를 한 번에. 딱지가 없는 글은 결과에 없다. */
    public Map<Integer, List<Ref>> load(Collection<Integer> sharingIds) {
        Map<Integer, List<Ref>> byId = new HashMap<>();
        if (sharingIds.isEmpty()) return byId;
        named.query(
            "SELECT f.sharing_id, f.kind, f.book, f.chapter, f.verse_start, f.verse_end, f.plan_slug, f.read_on, r.title,"
                + " f.doc, f.question_start, f.question_end"
                + " FROM sharing_refs f LEFT JOIN reading_plans r ON r.slug = f.plan_slug"
                + " WHERE f.sharing_id IN (:ids) ORDER BY f.sharing_id, f.position",
            new MapSqlParameterSource("ids", sharingIds),
            rs -> {
                LocalDate readOn = rs.getObject("read_on", LocalDate.class);
                byId.computeIfAbsent(rs.getInt("sharing_id"), k -> new ArrayList<>()).add(new Ref(
                    rs.getString("kind"), rs.getString("book"),
                    rs.getObject("chapter", Integer.class),
                    rs.getObject("verse_start", Integer.class),
                    rs.getObject("verse_end", Integer.class),
                    rs.getString("plan_slug"), readOn == null ? null : readOn.toString(), rs.getString("title"),
                    rs.getString("doc"),
                    rs.getObject("question_start", Integer.class),
                    rs.getObject("question_end", Integer.class)));
            });
        return byId;
    }

    public List<Ref> load(Integer sharingId) {
        return load(List.of(sharingId)).getOrDefault(sharingId, List.of());
    }

    private static LocalDate parseDate(String value) {
        if (value == null) throw badRef();
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException e) {
            throw badRef();
        }
    }

    private static ApiException badRef() {
        return ApiException.badRequest("붙인 말씀을 확인해 주세요.");
    }
}
