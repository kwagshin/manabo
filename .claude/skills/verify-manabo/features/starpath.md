# 한자 별길

사용자는 한자 학습 메뉴에서 한자 별길을 열어, 한자를 이루는 조각과 그 조각이 들어간 다른 한자를 별 지도처럼 따라가고, 별 찾기로 원하는 한자로 바로 이동하고, 현재 별의 카드에서 암기 풀이를 읽는다.

## Sub-features

- `star-open`: `/learn/game/` 첫 화면. 현재 별(`#map .cur`)은 `門`.
- `star-search`: `#star-query`(combobox "별 찾기")에 한자·훈음·읽기·번호를 넣으면 listbox "찾은 별"에 후보가 뜨고, 고르면 그 별로 이동.
- `star-walk`: 이웃 별 `#map .rel[data-k]`를 누르면 그 한자가 현재 별이 된다. 조각은 `#map .part[data-k]`.
- `star-card`: 현재 별을 누르면 카드가 열리고 `#explanation`에 원본 풀이, `#meaning`에 뜻.
- `star-history`: 이동마다 주소 해시가 바뀌어 브라우저 뒤로 가기로 이전 별에 돌아간다.
- `star-piece-notes`: 오른쪽 `#piece-notes`의 비교·게임 관계 링크.

## How to get to it (user POV)

- `/learn/`의 링크 "한자 별길". [journey]
- 한자 상세 "관련 한자" 절의 "<한자>의 한자 별길 펼쳐보기 (새 창)" 링크. 새 탭에서 그 한자가 현재 별로 열린다.
- 주소창 `/learn/game/#<한자>` 딥 링크.

## Driving it with Playwright

Preconditions:

- `scripts/manabo doctor`의 `GET /learn/game/ 200`이 OK다.
- `data/source/kanji.json`에 `魚`가 있고 조각이 `⺈`, `田`, `灬`이다.

- **별길 열기.** `/learn/`에서 이름이 정확히 "한자 별길"인 링크를 누른다. URL `/learn/game/`, `#map .cur`의 `data-k`가 `門`.
- **별 찾기.** `#star-query`에 `魚`를 입력한다. listbox "찾은 별"에 `魚`를 담은 option이 보인다.
- **후보 고르기.** 그 option을 누른다. `#map .cur`가 `魚`, `#map .part[data-k="⺈"]`, `[data-k="田"]`, `[data-k="灬"]`가 보인다.
- **이웃 따라가기.** 첫 `#map .rel`의 `data-k`를 읽고 누른다. `#map .cur`가 그 값.
- **뒤로 가기와 카드.** 브라우저 뒤로 가기 후 `#map .cur[data-k="魚"]`를 누른다. `#explanation` 글이 `kanji.json`의 `魚` 풀이와 정확히 같다.
- **실행.** `scripts/manabo drive starpath`. 증거는 `.verify-manabo/runs/<RUN_ID>/starpath/`.

## Gotchas

- 개발 서버는 `/learn/game/` 요청마다 Starpath를 다시 빌드한다. 첫 요청이 수백 ms 걸린다. 고정 대기 대신 `#map .cur`를 기다린다.
- 조각 전용 별(예 `𠂉`)의 카드는 `#explanation` 대신 `#meaning`이 `조각`이다.
- 상세 화면의 새 창 진입은 `popup` 이벤트로 받아야 한다. 같은 탭에서 열린다고 가정하면 실패한다.
- 한글 입력기 조합 중 Enter는 무시된다. Playwright `fill`은 조합을 거치지 않는다.
