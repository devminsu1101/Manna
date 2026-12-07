package com.manna.backend.sharing;

import com.manna.backend.domain.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.List;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * 나눔. init-db.sql의 sharings 테이블. 기도제목은 type='prayer'인 나눔이다(별도 테이블 없음).
 *
 * 성경 참조 4컬럼은 구절 선택기가 생길 때 매핑한다 — validate는 엔티티에 없는 컬럼을 문제 삼지
 * 않고, 전부 NULL이면 CHECK도 통과한다. sharing_communities는 엔티티 없이
 * SharingRepository의 네이티브 쿼리로만 다룬다.
 * 기도제목은 공동체와 엮지 않는다(D-3401): 그 사람의 것이고, 누가 보는지는 조회 시점의
 * "같은 방 active" 규칙이 정한다.
 */
@Entity
@Table(name = "sharings")
public class Sharing {

    public static final String DAILY = "daily";
    public static final String SCRIPTURE = "scripture";
    public static final String PRAYER = "prayer";
    public static final String PUBLIC = "public";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "author_id", nullable = false)
    private User author;

    @Column(nullable = false, length = 20)
    private String type;

    @Column(nullable = false, length = 20)
    private String visibility;

    @Column(nullable = false)
    private String body;

    /** 붙인 사진 주소(Vercel Blob). 배열 순서가 보이는 순서다. 최대 5장(DB CHECK). 기도제목은 늘 비어 있다. */
    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "photo_urls", nullable = false, columnDefinition = "text[]")
    private String[] photoUrls = new String[0];

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    protected Sharing() {} // JPA

    public Sharing(User author, String type, String visibility, String body) {
        this.author = author;
        this.type = type;
        this.visibility = visibility;
        this.body = body;
    }

    public Integer getId() {
        return id;
    }

    public User getAuthor() {
        return author;
    }

    public String getType() {
        return type;
    }

    public String getVisibility() {
        return visibility;
    }

    public String getBody() {
        return body;
    }

    /** 수정은 본문과 사진이다 — 타입·공유한 방은 고정(D-3504). */
    public void updateBody(String body) {
        this.body = body;
    }

    public List<String> getPhotoUrls() {
        return List.of(photoUrls);
    }

    /** 목록을 통째로 바꾼다. 방마다 글이 따로라(D-3507) 이 글의 사진만 바뀐다. */
    public void updatePhotos(List<String> urls) {
        this.photoUrls = urls.toArray(String[]::new);
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}
