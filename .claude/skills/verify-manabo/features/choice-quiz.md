# 사지선다

사용자는 JLPT·학년·문제 수를 골라 한자의 뜻과 음을 네 보기 중에서 고르는 퀴즈를 풀고, 문제마다 정답·오답 피드백을 받고, 결과 화면에서 점수와 틀린 한자를 보고, 틀린 것만 다시 푼다.

## Sub-features

- `quiz-setup`: `#gameJlpt`, `#gameGrade` 라디오와 `#gameCount`(10·25·50, 기본 10), 요약 `#gameScopeSummary`, `#gameStart` "시작하기".
- `quiz-answer`: `#gameGlyph` 한자, 보기 `.game-choice`(글자 `.answer-text`), `#gameNext`로 "확인" 후 "다음".
- `quiz-feedback`: `#gameFeedbackText`가 `정답 · N번 <훈음>` 또는 `오답 · 정답은 N번 <훈음>`. "그림 보기" `#gamePicture`.
- `quiz-keyboard`: `1`~`4`로 고르고 Enter로 제출·다음.
- `quiz-result`: `#gameResultScore` `a / b`, `#gameResultPercent`, `#gameMistakeCount`, 틀린 한자 "<한자> 간단 정보 보기" 버튼.
- `quiz-retry`: `#gameRetryMissed` 오답만, `#gameRetry` 새 문제, `#gameSettingsButton` 설정.
- `quiz-setup-error`: 조건에 맞는 한자가 부족하면 `#gameSetupError`.

## How to get to it (user POV)

- `/learn/`의 타일 "사지선다" (`#choose-choice`). [journey]
- 홈 `/`의 "사지선다 풀기" 링크.
- 주소창 `/learn/choice/`. 예전 주소 `/quiz/choice/`는 이곳으로 넘어온다.

## Driving it with Playwright

Preconditions:

- `scripts/manabo doctor`가 `FAIL` 없이 끝났다.
- `public/data/study-kanji.json`에 `초등학교 1학년` 한자가 10개 이상 있다.
- 정답은 문제 한자의 `study-kanji.json` `훈, 음` 값(앞뒤 공백 제거)이다.

- **설정.** `/learn/`에서 `#choose-choice`를 누른다. `#learningStatus`가 숨겨지면 `#gameGrade`의 `초등학교 1학년` 라벨을 누른다. `#gameCount` `10`이 선택돼 있고 `#gameStart`가 활성.
- **시작.** `#gameStart`를 누른다. `#gameProgress`가 `1 / 10`.
- **일부러 오답.** 1번 문제에서 정답 다음 보기를 누르고 `#gameNext`. `#gameFeedbackText`가 `오답 · 정답은 N번 <훈음>`.
- **정답.** 2~10번은 정답 보기를 누르고 `#gameNext`. `#gameFeedbackText`가 `정답 · N번 <훈음>`. 다시 `#gameNext`로 다음 문제.
- **결과.** `#gameResultScore` `9 / 10`, `#gameResultPercent` `90%`, `#gameMistakeCount` `1`, 버튼 "<틀린 한자> 간단 정보 보기".
- **오답 다시.** `#gameRetryMissed`를 누른다. `#gameProgress` `1 / 1`, `#gameGlyph`가 틀린 한자.
- **실행.** `scripts/manabo drive choice-quiz`. 증거는 `.verify-manabo/runs/<RUN_ID>/choice-quiz/`.

## Gotchas

- 문제와 보기 순서는 매번 무작위다. 화면의 한자를 읽고 데이터에서 정답을 찾는다. 위치를 고정해 고르지 않는다.
- 보기를 고르기만 하면 피드백이 뜨지 않는다. `#gameNext`(확인)를 눌러야 한다.
- "그림 보기"의 그림은 `/data/quiz-image/`와 `/media/`를 쓴다. `public/media`가 없으면 그림 검증은 막힌다.
- 데이터 로드 실패 시 `#learningStatus`가 `role=alert`이 되고 "다시 시도" `#learningRetry`가 뜬다. 정상 경로에서 이게 보이면 실패다.
