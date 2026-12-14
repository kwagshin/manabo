# 마나보 검색 노출 설정

## 공개 글과 구매자 전용 콘텐츠

홈에는 공개 글로 가는 버튼을 두지 않습니다. 검색이나 직접 주소로 들어온 방문자는 세 글을 이어서 읽을 수 있습니다. 각 글에는 읽기 연습과 정답이 HTML로 들어 있어 자바스크립트 없이도 읽을 수 있습니다. 아래 경로는 로그인이나 접속 코드가 필요 없습니다.

- `/` 마나보 홈과 PDF 샘플 안내
- `/tips/` 그림으로 일본어 한자 외우기
- `/tips/onyomi-kunyomi/` 음독과 훈독 구별하기
- `/tips/jlpt-n5/` 숫자와 날짜 읽기

`public/sitemap.xml`에는 위 네 페이지와 사이트 소개, 개인정보처리방침, 저작권 안내, 문의 페이지를 넣었습니다. `public/robots.txt`는 같은 사이트맵 주소를 안내합니다.

`/kanji/`, `/learn/`, `/reading/` 아래의 페이지는 접속 코드 확인 전에는 입장 화면으로 이동하므로 사이트맵에 넣지 않습니다. 이 경로는 HTML의 robots 메타 태그와 Cloudflare 응답 헤더에 모두 noindex를 설정합니다. 접속 코드 확인은 별도로 유지합니다. PDF 체험용 `/sample/`은 별도 경로와 기존 noindex 설정을 유지합니다.

## 상용한자 검색 미리보기

`/dictionary/愛/`처럼 문부성 번호가 있는 2,136자만 공개합니다. Vite가 개발 서버와 빌드 결과의 `/sitemap.xml`에 이 경로를 추가합니다. 공개 기본 주소 8개를 합하면 총 2,144개입니다. 한자별 HTML의 제목과 대표 주소, 색인 허용 여부, 구매자 페이지로 연결되는 링크 유무를 배포 전 검사합니다.

검색용 미리보기는 심플 그림, 획순, 풀이, 읽기와 예시 단어 최대 두 개를 보여 줍니다. 애니 그림과 추가 단어, 한자 별길, 다른 한자의 자세히 보기는 구매 안내를 엽니다. PDF 전용 12자와 별길 주소는 `/sample/`에만 유지하며 검색용 페이지와 서로 연결하지 않습니다.

## 글을 추가할 때

1. `tips/` 아래에 글을 작성하고 `scripts/study-tips.mjs`의 목록에 제목과 설명을 등록합니다. 레이아웃은 `src/tip-layout.html`을 사용합니다.
2. 공개할 글의 대표 주소를 `public/sitemap.xml`과 `tests/production/search.spec.js`에 추가합니다. 관련 글 링크는 공개 글 안에만 표시합니다.
3. `npm run build` 실행 후 `npm run test:browser:production -- tests/production/search.spec.js tests/production/admission.spec.js`로 대표 주소, 페이지 접근, 정답 열기와 입장 동작을 확인합니다.

## 성과 확인

[Google Search Console](https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Akanjimanabo.com) 검색 실적에서 검색 유형을 웹으로 선택하고 페이지에 `/tips/`를 포함한 결과를 봅니다. 검색어별 노출수와 클릭수를 함께 보고, 홈은 브랜드명 검색과 일반 검색을 구분해서 비교합니다. 처음 28일 동안은 새 글의 색인 상태와 검색어를 점검하고 이후 이전 28일과 비교합니다. 검색어 보고서에는 일부 검색어가 생략될 수 있습니다.

배포 확인과 검색 색인 확인은 별도입니다. URL 검사에서 Google이 선택한 대표 주소와 색인 상태를 확인합니다. 사이트맵 처리 성공만으로 검색 순위 상승을 판단할 수 없습니다.

- [Google의 사이트맵 안내](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap?hl=ko)
- [검색결과 설명 작성 방법](https://developers.google.com/search/docs/appearance/snippet?hl=ko)
- [내부 링크 권장사항](https://developers.google.com/search/docs/crawling-indexing/links-crawlable?hl=ko)
