# 마나보 검증 지도

이 폴더는 마나보 사용자 기능을 검증하는 유지 관리 원본이다. 조작 전에 이 색인을 읽고, 해당 기능 파일을 절차서로 쓴다.

## Baseline preconditions

- `scripts/manabo launch`로 `http://127.0.0.1:5273`에 이 체크아웃의 개발 서버를 띄운다.
- `scripts/manabo doctor`가 `FAIL` 없이 끝나야 한다. `public/media` `WARN`은 그림·획순을 검증할 때만 막힌다.
- 데이터는 체크아웃의 `data/source/*.json`과 `public/data/`다. 기대값은 화면이 아니라 이 파일에서 계산한다.
- 이번 실행이 띄우지 않은 인스턴스는 조작하지 않는다.

## Driving conventions

- 각 절차는 새 브라우저 컨텍스트에서, 분석 배너 `거부`로 시작한다.
- ARIA 역할과 이름, 그다음 `id`, 그다음 `data-*`를 핸들로 쓴다.
- 한자·검색어·버튼 이름은 적힌 그대로 쓴다.
- 브라우저 조작은 `scripts/manabo drive <journey>`의 Playwright journey로 한다. 새 절차는 `journeys/<feature>.spec.js`에 추가한다.
- 마나보는 서버 쪽 쓰기가 없다. 상태는 URL, history, localStorage에만 남는다.

## Proof and skip reporting

- 행동과 결과 상태를 함께 남긴다. `journal.md`, 행동별 스크린샷과 ARIA 스냅샷, trace.
- 저장되는 상태는 새로고침이나 뒤로 가기 뒤 두 번째 화면에서 다시 확인한다.
- 증거마다 기능 ID와 진입 경로를 적는다.
- 도달하지 못한 경로는 시도한 명령과 충족하지 못한 전제 조건을 보고한다.
- 다른 경로로 대신 검증한 진입점을 검증했다고 보고하지 않는다.

## Feature entry contract

각 기능 파일은 H1 제목과 사용자 동작을 설명하는 한 문단으로 시작하고, 다음 네 H2를 이 순서로 둔다.

1. `Sub-features`: 짧은 ID와 한 줄 설명.
2. `How to get to it (user POV)`: 모든 사용자 진입점. 현재 journey가 지나는 것에 `[journey]`를 붙인다.
3. `Driving it with Playwright`: `Preconditions:`로 시작하고, 행동마다 핸들과 관찰 가능한 결과를 짝지은 굵은 머리 항목.
4. `Gotchas`: 검증을 낭비하거나 무효로 만드는 함정.

구현 세부는 넣지 않는다. 사용자 경로, 안정 핸들, 필요한 상태, 명령, 관찰 가능한 증거만 적는다.

## Features

- [한자 도감](./kanji-directory.md): 검색·필터·정렬, 한자 상세, 도감 복귀와 URL 상태. journey `kanji-directory`.
- [한자 별길](./starpath.md): 별 찾기, 이웃 별 이동, 조각 표시, 카드 풀이. journey `starpath`.
- [사지선다](./choice-quiz.md): 학년·JLPT·문제 수 설정, 풀이와 피드백, 결과, 오답 다시 풀기. journey `choice-quiz`.
- [독해](./reading.md): 급수별 이야기, 본문 한자 간단 정보, 상세 이동과 복귀. journey `reading`.
- [단어](./jlpt-words.md): JLPT 단어 시험 설정 저장, 문제 풀이와 피드백. journey `jlpt-words`.
