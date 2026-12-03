# 독해

사용자는 JLPT 급수별 이야기를 고르고, 본문 속 한자를 눌러 간단 정보를 보고, 상세로 갔다가 뒤로 가기나 새로고침 뒤에도 같은 이야기와 위치로 돌아온다.

## Sub-features

- `read-start`: `/reading/` 첫 이야기 (`stories.json` 첫 항목, 현재 `story-1`).
- `read-level`: `#jlptStoryLevels button`으로 이야기 선택. 선택된 버튼 `aria-current="true"`, URL `?story=<id>`.
- `read-popover`: 본문 `#storyCopy .kanji-link`를 누르면 간단 정보 `#popoverGlyph`, `#popoverMeaning`.
- `read-detail`: `#popoverGo`로 `/kanji/<한자>/`.
- `read-restore`: 뒤로 가기·새로고침 뒤 같은 `#storyTitle`과 스크롤 위치.
- `read-retry`: 데이터 실패 시 `#learningRetry` "다시 시도".

## How to get to it (user POV)

- `/learn/`의 타일 "독해" (`#choose-reading`). [journey]
- 홈 `/`의 "독해 시작하기" 링크.
- 주소창 `/reading/?story=<id>` 북마크.

## Driving it with Playwright

Preconditions:

- `scripts/manabo doctor`가 `FAIL` 없이 끝났다.
- `data/source/stories.json`에 이야기가 2개 이상이고, 두 번째 급수 이야기 본문에 `.kanji-link`가 있다.

- **독해 시작.** `/learn/`에서 `#choose-reading`을 누른다. URL `/reading/`, `#storyTitle`이 `stories.json` 첫 제목.
- **이야기 고르기.** 두 번째 `#jlptStoryLevels button`을 누른다. 그 버튼 `aria-current="true"`, `#storyTitle`이 `stories.json`의 한 제목, URL `story=<그 id>`.
- **본문 한자.** 첫 `#storyCopy .kanji-link`의 글자를 읽고 누른다. `#popoverGlyph`가 그 글자.
- **상세.** `#popoverGo`를 누른다. `[data-entry-kanji]`가 그 글자.
- **복귀.** 뒤로 가기, 그다음 새로고침. 두 번 모두 `#storyTitle`이 같은 제목.
- **실행.** `scripts/manabo drive reading`. 증거는 `.verify-manabo/runs/<RUN_ID>/reading/`.

## Gotchas

- 스크롤 위치 복원까지 증명하려면 `tests/browser/reading-navigation.spec.js`처럼 좁은 화면(390×844)에서 아래쪽 한자를 써야 한다. 현재 journey는 제목 유지만 확인한다.
- 독해 화면은 `stories.json`과 `study-kanji.json`을 함께 받는다. 둘 중 하나가 실패하면 `#learningStatus`가 경고로 바뀐다.
- 팝오버는 바깥을 누르거나 Escape로 닫힌다. 다음 행동 전에 닫혔는지 확인한다.
