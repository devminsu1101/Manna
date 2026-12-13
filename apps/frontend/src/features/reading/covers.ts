/**
 * 챌린지 대표 사진. 읽기표 slug → public/ 아래 경로.
 *
 * 사진을 넣으려면 `public/reading/`에 파일을 두고 여기에 한 줄을 더한다. 없으면 성경 마스코트를 쓴다.
 * 공동체가 직접 챌린지를 만들게 되면 이 표는 읽기표의 사진 주소 컬럼으로 옮긴다.
 */
const COVERS: Record<string, string> = {
  // 교회가 배포한 읽기표 앞·뒷면. 카드와 시트의 칸에 맞춰 가운데를 잘라 보여 준다.
  "sigwang-2027": "/reading/sigwang-2027.webp",
  "sigwang-2027-prep": "/reading/sigwang-2027-prep.webp",
};

export function readingCover(slug: string): { src: string; photo: boolean } {
  const src = COVERS[slug];
  return src ? { src, photo: true } : { src: "/mascot/bible.png", photo: false };
}
