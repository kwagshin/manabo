# 한자 도감

사용자는 한자 도감에서 한자를 검색하고 JLPT·학년·획수로 거르고 정렬을 바꾼 뒤, 한자 하나의 상세(암기 풀이, 일본어 읽기, 예시 단어, 그림, 획순)를 열고, 같은 검색 상태로 목록에 돌아온다.

## Sub-features

- `dir-search`: 한자·훈음·읽기·교재 번호·`8획` 같은 획수로 검색한다. 개수 `N자`가 바뀌고 URL에 `q`가 남는다.
- `dir-filter`: `#directory-jlpt`, `#directory-grade`, `#directory-strokes`로 거른다.
- `dir-sort`: `#directory-sort`의 `ministry`(기본), `memory`, `strokes`, `sound`.
- `dir-empty`: 결과가 없으면 `0자`와 "조건에 맞는 한자가 없습니다." 안내.
- `dir-reset`: `[data-directory-reset]`로 검색어·필터·URL을 처음으로.
- `dir-detail`: `/kanji/<한자>/` 상세. 제목, 일본어 읽기, 예시 단어, 그림, 획순.
- `dir-return`: 상세의 `[data-entry-catalog]`("한자 도감으로")로 같은 검색 상태 복귀.
- `dir-more`: 96개 넘는 결과의 `[data-directory-more]` 더 보기.

## How to get to it (user POV)

- 홈 `/`의 "한자 도감 열기" 링크. [journey]
- 모든 학습 화면 위 탭 "한자 도감" (`#navKanji`).
- 주소창에 `/kanji/` 또는 `/kanji/?q=<검색어>` 같은 북마크.
- 독해·퀴즈의 한자 간단 정보에서 `#popoverGo`로 상세를 연 뒤 "한자 도감으로".

## Driving it with Playwright

Preconditions:

- `scripts/manabo doctor`가 `FAIL` 없이 끝났다.
- `data/source/kanji.json`에 `木`(훈음 `나무 목`)이 있다.
- 기대 개수: 기본 목록은 `문부성 > 0`인 행 수, `나무` 검색은 `한자·훈, 음·훈·음`을 이은 문자열에 `나무`가 들어간 행 수.

- **도감 열기.** 홈에서 링크 "한자 도감 열기"를 누른다. URL이 `/kanji/`, `[data-directory-count]`가 기본 개수 (현재 데이터 `2,136자`).
- **검색.** `#directory-q`에 `나무`를 입력한다. 개수가 계산값 (현재 `7자`), `[data-directory-grid]` 안에 이름이 정확히 `木 나무 목`인 링크, URL `q=나무`.
- **상세 열기.** 그 링크를 누른다. `[data-entry-kanji]`가 `木`, `h1`에 `나무 목`, 제목 "일본어 읽기"와 "예시 단어"가 보인다.
- **복귀와 저장 확인.** `[data-entry-catalog]`를 누르고 새로고침한다. `#directory-q` 값이 `나무`, 개수가 그대로.
- **빈 결과.** `검색결과없음`을 입력한다. 개수 `0자`, `[data-directory-message]`에 "조건에 맞는 한자가 없습니다.".
- **초기화.** `[data-directory-reset]`를 누른다. 검색어 비움, 기본 개수, URL에 `q` 없음.
- **실행.** `scripts/manabo drive kanji-directory`. 증거는 `.verify-manabo/runs/<RUN_ID>/kanji-directory/`.
- **필터·정렬.** 현재 journey 밖이다. `tests/browser/kanji-index.spec.js`의 `#directory-sort`·`#directory-jlpt`·`#directory-grade`·`#directory-strokes` 절차를 journey로 옮겨 검증한다.

## Gotchas

- 그림과 획순은 `public/media/`가 있어야 보인다. 없으면 "심플 그림을 불러오지 못했어요"와 "획순을 불러오지 못했어요"가 정상적으로 뜬다. 이것을 앱 버그로 보고하지 않는다. 검증하려면 SKILL.md Gotchas의 `npm run media:restore` 조건을 따른다.
- 기본 정렬 `ministry`는 문부성 번호가 있는 한자만 센다. 검색어를 넣으면 개수 기준이 달라지므로 화면 숫자를 베끼지 말고 데이터로 계산한다.
- 학년 `참고`를 고르면 정렬이 `memory`로 바뀌고 `ministry` 선택지가 비활성화된다.
- 일본어 읽기(`もん`, `あいだ`) 검색은 처음 한 번 `/data/kana-search.json`을 더 받는다. 첫 입력 직후 바로 개수를 단정하지 말고 기대 결과를 기다린다.
- 목록은 96개씩 그린다. 결과가 많으면 원하는 링크가 첫 화면에 없을 수 있다.
