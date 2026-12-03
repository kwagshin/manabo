# 단어

사용자는 JLPT 시험지 형식의 단어 문제를 모드(읽기·표기), 급수(여러 개), 문제 수로 설정해 풀고, 설정은 브라우저에 저장되어 다시 열어도 유지된다.

## Sub-features

- `words-setup`: `#vocab-settings`의 `mode`(`reading`, `writing`), `level`(`N5`~`N1`, 여러 개), `count`(10·20·30·40·50). 기본 `reading`, `N5`, `20`.
- `words-summary`: `#vocab-summary`가 `<선택 급수 단어 수 합>단어 중 <문제 수>문제`. 아무 모드나 급수가 없으면 "모드와 급수를 하나 이상 골라 주세요"와 `#vocab-start` 비활성.
- `words-persist`: 설정이 새로고침 뒤에도 유지된다.
- `words-exam`: `#vocab-start` 후 `#exam-counter` `1/N`, `#exam-level`, `#exam-section`, 보기 `.exam-answer`, `#exam-submit`.
- `words-feedback`: 제출 뒤 `#exam-feedback`.
- `words-result`: 마지막 문제 뒤 "결과 보기", `#result-score`, "새 문제로 다시 풀기".
- `words-retry-load`: 단어 파일 실패 시 `#vocab-status` "다시 눌러" 안내.

## How to get to it (user POV)

- `/learn/`의 `.quiz-shelf` 링크 "단어". [journey]
- 주소창 `/learn/words/`.

## Driving it with Playwright

Preconditions:

- `scripts/manabo doctor`의 `GET /learn/words/ 200`이 OK다.
- 기대 단어 수는 `public/data/jlpt-words/<급수>.json` 배열 길이다 (현재 N5 `254`, N4 `670`).

- **단어 열기.** `/learn/`의 `.quiz-shelf`에서 이름이 정확히 "단어"인 링크를 누른다. URL `/learn/words/`, `#vocab-summary` `254단어 중 20문제`.
- **설정 바꾸기.** `level` `N4` 라벨과 `count` `10` 라벨을 누른다. `#vocab-summary` `924단어 중 10문제` (N5+N4).
- **저장 확인.** 새로고침한다. `N5`, `N4`, `10`이 체크된 채이고 요약도 같다.
- **시작.** `#vocab-start`를 누른다. `#exam-counter` `1/10`.
- **답하기.** 첫 `.exam-answer`를 누르고 `#exam-submit`. `#exam-feedback`이 보인다.
- **실행.** `scripts/manabo drive jlpt-words`. 증거는 `.verify-manabo/runs/<RUN_ID>/jlpt-words/`.

## Gotchas

- 급수는 여러 개 선택이다. `N4`를 누르면 `N5`가 해제되지 않고 더해진다.
- 단어 파일은 시작할 때 선택한 급수만 받는다. 설정 화면에서는 `/data/jlpt-words/`를 요청하지 않는다.
- 문제는 무작위다. 정답을 맞혀야 하는 절차라면 `#exam-level`과 문제 글자를 읽고 `public/data/jlpt-words/<급수>.json`에서 찾는다.
- localStorage가 막힌 브라우저에서도 동작해야 하지만 그때는 설정이 저장되지 않는다.
