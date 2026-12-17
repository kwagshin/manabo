import "./cinema.css";
import { filterDirectory } from "./material-directory-data.js";
import { loadReadingIndex, readingQuery } from "./reading-search.js";

const films = JSON.parse(document.querySelector(".cinema").dataset.films);
const byId = id => document.getElementById(id);
const play = byId("play-film");
const status = byId("film-status");
const list = byId("film-list");
const levels = byId("film-levels");
const query = byId("film-query");
const clear = byId("film-clear");
const empty = byId("film-empty");
let searchVersion = 0;
let directoryRequest;

async function searchList() {
  const version = ++searchVersion;
  const q = query.value.trim();
  clear.hidden = !query.value;
  byId("film-heading").textContent = q ? "검색 결과" : "상영 목록";
  if (!q) {
    for (const row of list.querySelectorAll("button")) row.hidden = false;
    empty.hidden = true;
    byId("film-progress").hidden = false;
    draw();
    return;
  }
  byId("film-progress").hidden = true;
  byId("film-position").textContent = "";
  try {
    directoryRequest ??= fetch("/data/kanji-index.json").then(response => {
      if (!response.ok) throw Error("directory");
      return response.json();
    }).catch(error => { directoryRequest = undefined; throw error; });
    const [{rows}, readings] = await Promise.all([directoryRequest, readingQuery(q) ? loadReadingIndex() : {}]);
    if (version !== searchVersion) return;
    const matches = new Set(filterDirectory(rows, {q}, new Map(), readings).map(row => row["한자"]));
    let count = 0;
    queue.forEach((film, i) => {
      const found = matches.has(film.ch);
      list.children[i].hidden = !found;
      if (found) count++;
    });
    list.scrollTop = 0;
    byId("film-position").textContent = count + "편";
    empty.hidden = count > 0;
    empty.textContent = "선택한 급수에 검색어와 맞는 영상이 없어요.";
  } catch {
    if (version !== searchVersion) return;
    for (const row of list.querySelectorAll("button")) row.hidden = true;
    empty.hidden = false;
    empty.textContent = "검색 자료를 불러오지 못했어요. 다시 시도해 주세요.";
  }
}
query.oninput = searchList;
clear.onclick = () => {
  query.value = "";
  searchList();
  query.focus();
};
let queue = films, index = 0, player, ready = false, playing = false, errors = 0;
let skipTimer, lastTime = 0;

function make(tag, text = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function draw() {
  const film = queue[index];
  byId("film-kanji").textContent = film.ch;
  byId("film-name").textContent = film.name;
  byId("film-number").textContent = "교재 번호 " + film.number;
  byId("film-grade").textContent = film.level === "참고" ? film.level : "JLPT " + film.level;
  if (!query.value.trim()) byId("film-position").textContent = (index + 1) + " / " + queue.length;
  Object.assign(byId("film-progress"), { max: queue.length, value: index + 1 });
  list.querySelector("[aria-current]")?.removeAttribute("aria-current");
  const row = list.children[index];
  row.setAttribute("aria-current", "true");
  if (!query.value.trim()) revealRow(row);
  byId("prev-film").disabled = !index;
  byId("next-film").disabled = index + 1 === queue.length;
}

function revealRow(row) {
  const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
  if (top < 0 || top + row.offsetHeight > list.clientHeight) list.scrollTop += top;
}

function select(i, start = true) {
  clearTimeout(skipTimer);
  lastTime = 0;
  index = i;
  delete play.dataset.finished;
  draw();
  if (!ready) return;
  status.textContent = "";
  playing = false;
  play.textContent = "상영 시작하기";
  if (start) player.loadVideoById(queue[index].id);
  else player.cueVideoById(queue[index].id);
}

function schedule() {
  const checked = Array.from(levels.querySelectorAll(":checked"), n => n.value);
  for (const input of levels.querySelectorAll("input")) input.disabled = checked.length === 1 && input.checked;
  queue = films.filter(f => checked.includes(f.level));
  // The generated list already follows the directory’s memory order.
  const order = byId("film-order").value;
  if (order === "book") queue.sort((a, b) => a.number - b.number);
  if (order === "mix") {
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
  }
  list.replaceChildren(...queue.map((film, i) => {
    const button = make("button");
    const ch = make("b", film.ch);
    ch.lang = "ja";
    button.append(make("small", film.number), ch, film.name, make("small", film.level));
    button.onclick = () => select(i);
    return button;
  }));
  list.append(empty);
  errors = 0;
  select(0, playing);
  if (query.value) searchList();
}

for (const level of ["N5","N4","N3","N2","N1","참고"]) {
  const count = films.filter(f => f.level === level).length;
  if (!count) continue;
  const label = make("label");
  const input = Object.assign(make("input"), { type:"checkbox", checked:true, value:level });
  label.append(input, make("b", level), make("small", count + "편"));
  levels.append(label);
}
levels.onchange = byId("film-order").onchange = schedule;
byId("prev-film").onclick = () => select(index - 1);
byId("next-film").onclick = () => select(index + 1);
play.onclick = () => {
  clearTimeout(skipTimer);
  if (playing) player.pauseVideo();
  else if (play.dataset.finished) select(0);
  else player.playVideo();
};

function state({data}) {
  if (!ready || player.getVideoData().video_id !== queue[index].id) return;
  playing = data === YT.PlayerState.PLAYING;
  if (playing) {
    errors = 0;
    status.textContent = "";
    play.textContent = "일시정지";
  } else if (data === YT.PlayerState.PAUSED && !play.dataset.finished) play.textContent = "이어 보기";
  else if (data === YT.PlayerState.ENDED) finish();
}

function finish() {
  if (index + 1 < queue.length) select(index + 1);
  else {
    playing = false;
    player.pauseVideo();
    play.dataset.finished = "true";
    play.textContent = "처음부터 보기";
    status.textContent = "모든 영상을 다 봤어요.";
  }
}

// Shorts may loop without emitting ENDED. Detect the wrap on the active video.
function checkLoop() {
  if (!playing || player.getVideoData().video_id !== queue[index].id) return;
  const time = player.getCurrentTime();
  const duration = player.getDuration();
  const wrapped = duration > 0 && lastTime > duration * .8 && time < duration * .2;
  lastTime = time;
  if (wrapped) finish();
}

function failed({data}) {
  clearTimeout(skipTimer);
  playing = false;
  if (++errors < 3 && index + 1 < queue.length && data !== 153) {
    status.textContent = "재생할 수 없는 영상이라 다음 편으로 넘어가요.";
    skipTimer = setTimeout(() => select(index + 1), 1800);
  } else {
    status.textContent = "YouTube 재생을 시작하지 못했어요. 오류 " + data;
    play.textContent = "다시 시도";
  }
}
function blocked() {
  playing = false;
  play.textContent = "재생하기";
  status.textContent = "자동 재생이 차단됐어요. 재생 버튼을 눌러 주세요.";
}
function offline() {
  if (!ready) status.textContent = "YouTube에 연결하지 못했어요. 연결을 확인한 뒤 새로고침해 주세요.";
}
if (films.length) {
  schedule();
  window.onYouTubeIframeAPIReady = () => {
    const initial = queue[index].id;
    player = new YT.Player("film-player", {
      videoId: initial, width:"100%", height:"100%",
      playerVars: { playsinline:1, rel:0, origin:location.origin },
      events: {
        onReady() {
          ready = true;
          setInterval(checkLoop, 150);
          play.disabled = false;
          status.textContent = "";
          player.getIframe().title = "한자 암기 영상";
          if (queue[index].id !== initial) select(index, false);
        },
        onStateChange:state, onError:failed, onAutoplayBlocked:blocked
      }
    });
  };
  const api = make("script");
  api.src = "https://www.youtube.com/iframe_api";
  api.onerror = offline;
  document.head.append(api);
  setTimeout(offline, 15000);
} else {
  query.disabled = true;
  status.textContent = "상영할 영상이 없어요.";
  byId("prev-film").disabled = byId("next-film").disabled = true;
}
