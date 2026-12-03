---
name: verify-manabo
description: 마나보(일본어 한자 학습 Vite 정적 사이트)를 로컬 개발 서버로 띄우고 실제 Chromium에서 사용자처럼 조작해 증거를 남기는 검증 스킬. 한자 도감·한자 별길·사지선다·독해·단어 화면의 변경이 "실제로 동작한다"를 증명하거나, 리뷰어가 그 증명을 재현할 때 사용한다.
---

# verify-manabo

마나보의 사용자 표면은 브라우저 웹 UI 하나다. 서버 API나 CLI는 없다. 로컬 확인은 Vite 개발 서버(`vite.config.js`)로 하며, 이 서버가 `/learn/`·`/learn/game/`·`/reading/`을 `python3 previews/starpath/preview.py`로 그때그때 렌더한다.

모든 명령은 저장소 루트에서 실행한다. 조작은 `scripts/manabo` 한 파일로 한다.

```sh
S=.claude/skills/verify-manabo/scripts/manabo
$S launch            # 5273 포트에 기동, 준비될 때까지 대기
$S doctor            # 읽기 전용 점검
$S drive kanji-directory   # 기능 하나 조작, 증거 저장 (all 이면 전부)
$S cleanup           # 이 체크아웃이 띄운 서버만 종료
```

기능별 조작 절차와 성공 판정은 [`features/README.md`](features/README.md)에서 고른다. 기능 지도에 적힌 진입 경로를 모두 지나야 그 기능을 검증했다고 말할 수 있다.

## Launch

1. 필요 도구: Node.js(로컬 검증 26.9.0, CI 24), `python3` 3.9 이상, `lsof`, `curl`, Playwright Chromium(`npx playwright install chromium`).
2. `$S launch [port]` (기본 `5273`).
   - `node_modules`가 없으면 `npm ci`를 먼저 돌린다.
   - 포트가 이미 열려 있으면 바로 실패한다. 남이 띄운 서버를 재사용하지 않는다.
   - `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port <port> --strictPort`를 `nohup`으로 띄우고 PID·로그·시작 커밋을 `.verify-manabo/instances/<port>/`에 기록한다.
3. 준비 판정은 두 단계다.
   - 로그 `.verify-manabo/instances/<port>/vite.log`에 `➜  Local:   http://127.0.0.1:<port>/` 줄이 나온다 (보통 2초 이내).
   - `/`, `/kanji/`, `/kanji/木/`, `/learn/`, `/learn/choice/`, `/learn/words/`, `/learn/game/`, `/reading/`, `/data/kanji-index.json`, `/data/study-kanji.json`, `/data/stories.json`이 모두 200을 준다. `/learn/game/`은 Starpath 빌드와 Python 렌더를 거치므로 이 응답이 와야 "쓸 수 있는" 상태다.
   - 성공 시 마지막 줄: `READY http://127.0.0.1:<port>/ pid=<pid> log=<path>`.
4. 빈 상태에서 시작해도 된다. 서버 데이터베이스가 없다. 기동 시 Vite 설정이 `data/source/*.json`에서 `/kanji/`, `/book/`, `/learn/index.html`, `public/data/kanji-index.json` 같은 생성 파일을 체크아웃 안에 다시 쓴다. 모두 `.gitignore` 대상이라 `git status`는 바뀌지 않는다.
5. 종료는 [Cleanup](#cleanup)을 따른다.

### Isolate

- 같은 체크아웃에서 포트만 달리해 두 인스턴스를 동시에 띄우고 동시에 Drive할 수 있다 (`$S launch 5273`, `$S launch 5274` 뒤 `$S drive --port 5273 ...`와 `$S drive --port 5274 ...`를 같은 초에 병렬 실행해 확인함). 각 인스턴스는 `.verify-manabo/instances/<port>/`, 각 Drive는 자기 `.verify-manabo/runs/<RUN_ID>/`를 쓴다.
- 브라우저 상태(분석 동의, 테마, 단어 설정의 localStorage)는 origin별이라 포트가 다르면 섞이지 않는다. Playwright는 테스트마다 새 컨텍스트를 쓴다.
- 데이터 폴더는 인스턴스별로 나눌 수 없다. 데이터와 생성 파일이 체크아웃 자체에 있다. 데이터가 다른 두 인스턴스가 필요하면 `git worktree add`로 체크아웃을 따로 만들고 각자 `npm ci` 후 띄운다.
- 피해야 할 포트: `4173`은 `npm run test:browser`, `4174`는 운영 빌드 테스트 설정, `49190`은 `npm run preview:study`가 쓴다.

## Doctor

`$S doctor [port]`는 아무것도 바꾸지 않고 다음을 확인한다. 하나라도 `FAIL`이면 종료 코드 1이다. 이상해 보이면 무엇보다 먼저 이것을 돌린다.

- 기록된 PID가 살아 있고, 작업 폴더가 이 체크아웃이며, 명령이 `vite.js --port <port>`이다.
- 그 PID가 `127.0.0.1:<port>`를 소유한다.
- 시작 커밋과 현재 `HEAD` 비교. 다르면 `WARN`. Vite는 작업 트리를 그대로 서비스하지만 `vite.config.js`나 생성기 스크립트가 바뀌었으면 다시 띄운다.
- Launch의 준비 경로가 모두 200.
- `public/media` 유무. 없으면 `WARN` ([Gotchas](#gotchas)).

## Drive

하네스는 Playwright(`@playwright/test` 1.64.1, Chromium)다. 저장소 테스트(`tests/browser/*.spec.js`)의 셀렉터를 그대로 재사용한다.

- 실행: `$S drive [--port N] <journey...|all>`. journey 이름은 `journeys/<name>.spec.js`의 `<name>`이다: `kanji-directory`, `starpath`, `choice-quiz`, `reading`, `jlpt-words`.
- `drive`는 먼저 `doctor`를 조용히 돌리고, 통과해야 `playwright test -c .claude/skills/verify-manabo/playwright.config.js`를 실행한다. 설정은 `MANABO_URL`, `MANABO_EVIDENCE`가 없으면 일부러 실패하므로 직접 `npx playwright test`로 부르지 않는다.
- 모든 journey는 공통 규칙(`journeys/support.js`)을 따른다.
  - 첫 화면의 분석 배너(`region` "방문 분석 선택")에서 `거부` 버튼을 눌러 실제 첫 방문 경로로 시작한다. localStorage를 미리 심지 않는다.
  - `127.0.0.1` 밖 요청(Clarity 분석, 광고, 웹폰트)만 차단한다. 앱 자신의 HTML·JSON·스크립트는 mock하지 않는다.
  - 기대값은 화면에서 베끼지 않고 원본 데이터에서 계산한다 (`data/source/kanji.json`, `data/source/stories.json`, `public/data/study-kanji.json`, `public/data/jlpt-words/N*.json`).
  - 잡히지 않은 페이지 오류(`pageerror`)가 하나라도 있으면 실패한다.
- 새 journey를 추가할 때도 `support.js`의 `test`, `evidence`, `refuseAnalytics`를 쓰고 기능 지도 파일을 함께 갱신한다. 안정 핸들 우선순위: ARIA 역할·이름 → `id` → `data-*` 속성. 좌표나 Tab 순서에 기대지 않는다.

## Evidence

- 위치: `.verify-manabo/runs/<RUN_ID>/`. `.gitignore` 대상이며 Cleanup이 지우지 않는다.
  - `RUN_ID` 기본값은 `YYYYmmdd-HHMMSS-p<port>-<drive PID>`라서 같은 초에 시작한 동시 Drive도 폴더를 나눠 쓴다. `drive`가 첫 줄 `evidence: <path>`로 실제 폴더를 알려 준다.
  - 직접 정하려면 `RUN_ID=<값> $S drive ...` (영문·숫자·`.`·`_`·`-`). 이미 있는 ID는 `FAIL evidence folder ... already exists`로 거부하며 기존 증거를 덮어쓰지 않는다. 동시 Drive에 같은 ID를 주면 하나만 실행된다.
- 내용:
  - `<feature>/NN-<행동>.png` 와 `<feature>/NN-<행동>.aria.yml`: 각 사용자 행동 직후 화면과 ARIA 스냅샷.
  - `<feature>/journal.md`: 행동마다 URL, 한 행동, 관찰한 결과.
  - `playwright/<test>/trace.zip`: 전체 trace (`npx playwright show-trace <path>`), 마지막 화면 `test-finished-1.png`, 실패 시 `error-context.md`.
  - `report.json`, `html/index.html`: 통과·실패 요약.
- 증명 기준:
  - 사용자 경로로 조작한다. 내부 함수 호출, 테스트 전용 엔드포인트, localStorage 직접 쓰기로 상태를 만들지 않는다.
  - 행동과 그 결과 상태를 함께 남긴다. 마지막 화면 한 장으로는 부족하다.
  - 저장되는 부수효과는 두 번째 화면에서 다시 확인한다. 예: URL 검색어는 새로고침 뒤에도 유지, 단어 설정은 새로고침 뒤에도 체크됨, 독해 이야기는 뒤로 가기·새로고침 뒤에도 같은 제목.
  - mock은 앱 밖 경계(분석·광고·폰트)에만 쓴다.
  - 실패하면 통과하도록 절차를 약하게 바꾸지 않는다. 데이터에 전제 조건이 없으면 실패로 보고하고 이유를 해당 기능 파일 `Gotchas`에 적는다.

## Cleanup

- `$S cleanup [port]` 또는 `$S cleanup --all`.
- 기록된 PID가 이 체크아웃의 `vite.js --port <port>`일 때만 `TERM`, 10초 뒤에도 살아 있으면 `KILL`한다. 프로세스 이름으로 죽이지 않는다. 조건이 맞지 않으면 `KEEP`을 출력하고 손대지 않는다.
- 포트에 리스너가 남지 않았는지 확인한 뒤 `.verify-manabo/instances/<port>/`만 지운다. 마지막에 `evidence kept: .verify-manabo/runs (N files)`를 출력한다.
- Vite가 닫히며 `$TMPDIR/manabo-starpath-dev-<pid>.html`을 스스로 지운다.
- 확인: `lsof -nP -iTCP:<port> -sTCP:LISTEN` 결과가 비어 있어야 하고, `ls .verify-manabo/runs/<RUN_ID>`에 증거가 남아 있어야 한다.
- 실패한 시도 뒤에도 매번 cleanup을 돌린다.

## Helpers

| 파일 | 용도 | 실행 |
| --- | --- | --- |
| `scripts/manabo` | 기동·점검·조작·정리·상태 | `.claude/skills/verify-manabo/scripts/manabo <launch\|doctor\|drive\|cleanup\|status>` |
| `playwright.config.js` | journey 전용 설정 (trace·스크린샷 항상, 작업자 1, 증거 폴더 출력) | `scripts/manabo drive`가 부른다 |
| `journeys/support.js` | 외부 요청 차단, 분석 배너 거부, 증거 기록기, 원본 데이터 읽기 | journey에서 `import` |
| `journeys/*.spec.js` | 기능별 사용자 여정 | `scripts/manabo drive <name>` |

`$S status`는 살아 있는 인스턴스의 `meta`와 증거 실행 목록을 보여 준다.

## Gotchas

- `public/media/`는 Git에 없다. 없으면 상세 화면의 그림(`/media/image*/`)과 획순(`/media/stroke/`)이 404가 되어 "심플 그림을 불러오지 못했어요", "획순을 불러오지 못했어요"가 뜬다. 기동과 다른 기능은 막히지 않는다. 그림·획순을 검증하려면 `npm run media:restore`가 필요한데, 이것은 공개 사이트 `https://kanjimanabo.com`에서 파일을 내려받는다. 이 작업공간에서는 공개 사이트 접근을 사람이 승인한 경우에만 돌린다.
- 실행 금지: `npm run deploy`, `wrangler deploy`, `npm run release:assets`, `npm run sync-data`, `npm run sync-media` (외부 시트·저장소·운영에 쓴다), `npm run test:browser:production`.
- `npm run test:browser`는 별도로 4173 포트에 자기 서버를 띄운다. 이 스킬의 인스턴스와 겹치지 않는다.
- `lsof`가 PID 소유 확인에 필요하다. macOS에는 기본으로 있다.
