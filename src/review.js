import "./review.css";
import { parseReadings } from "./reading-groups.js";

const id = key => document.getElementById("review-" + key);
const form = id("settings");
const levels = ["N5", "N4", "N3", "N2", "N1"];
const counts = JSON.parse(form.dataset.counts);
const glyph = id("glyph");
const toggle = id("art").querySelector("button");
const image = id("art").querySelector("img");
const catalog = new Map();
const words = new Map();
let buckets, set, queue, history, known, round, wordsMode, loading = false;

function el(tag, value = "") {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function option(parent, type, name, value, checked) {
  const label = el("label");
  const input = Object.assign(el("input"), { type, name, value, checked });
  label.append(input);
  id(parent).append(label);
  return label;
}
for (const level of levels) {
  option("levels", "checkbox", "level", level, level === "N5").append(el("b", level), el("small"));
}
for (const size of [10, 20, 30, 40, 50]) {
  option("sizes", "radio", "size", size, size === 20).append(String(size));
}

const selected = () => new FormData(form).getAll("level");
function update() {
  const isWord = form.elements.mode.value === "words";
  const choices = selected();
  id("levels").querySelectorAll("small").forEach((node, i) => {
    const n = isWord ? counts[levels[i]] : [...catalog.values()].filter(x => x.level === levels[i]).length;
    node.textContent = n ? n.toLocaleString("ko-KR") + (isWord ? "개" : "자") : "";
  });
  id("summary").textContent = choices.length ? choices.join(" · ") + " / " + form.elements.size.value + (isWord ? "개" : "자") : "급수를 선택해 주세요.";
  id("start").disabled = loading || !choices.length;
}
form.onchange = update;

async function data(path) {
  const response = await fetch("/data/" + path + ".json");
  if (!response.ok) throw new Error(path);
  return response.json();
}

async function load(choices) {
  if (loading) return;
  loading = true;
  id("start").disabled = true;
  id("status").textContent = "학습 자료를 불러오고 있어요.";
  try {
    if (!catalog.size) {
      const rows = await data("review");
      for (const row of rows) catalog.set(row.ch, row);
    }
    if (choices) {
      wordsMode = form.elements.mode.value === "words";
      if (wordsMode) await Promise.all(choices.map(async level => {
        if (!words.has(level)) words.set(level, await data("jlpt-words/" + level));
      }));
      buckets = choices.map(level => {
        const list = wordsMode ? [...words.get(level)] : [...catalog.values()].filter(x => x.level === level);
        for (let i = list.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [list[i], list[j]] = [list[j], list[i]];
        }
        return list;
      });
      id("range").textContent = choices.join(" · ");
      id("title").textContent = wordsMode ? "단어 회독" : "한자 회독";
      id("undo").textContent = wordsMode ? "← 이전 단어" : "← 이전 한자";
      form.hidden = true;
      id("session").hidden = false;
      nextSet();
    }
    id("status").textContent = "";
  } catch (error) {
    console.error(error);
    exit();
    id("status").textContent = "자료를 불러오지 못했어요. 회독 시작하기를 다시 눌러 주세요.";
  } finally {
    loading = false;
    update();
  }
}
form.onsubmit = event => {
  event.preventDefault();
  const choices = selected();
  if (!choices.length || loading) return;
  for (const field of form.querySelectorAll("fieldset")) field.disabled = true;
  load(choices).finally(() => {
    for (const field of form.querySelectorAll("fieldset")) field.disabled = false;
    update();
  });
};

function nextSet() {
  set = [];
  while (set.length < Number(form.elements.size.value) && buckets.length) {
    const bucket = buckets.shift();
    if (bucket.length) set.push(bucket.pop());
    if (bucket.length) buckets.push(bucket);
  }
  round = 0;
  repeat();
}
function repeat() {
  round++;
  queue = [...set];
  history = [];
  known = 0;
  show();
}
function show() {
  id("round").textContent = round + "회독";
  id("known").textContent = "알아요 " + known + " / " + set.length;
  id("again").textContent = "남은 수 " + queue.length;
  Object.assign(id("progress"), { max: set.length, value: known });
  id("undo").disabled = !history.length;
  id("play").hidden = !queue.length;
  id("done").hidden = !!queue.length;
  id("answer").hidden = id("art").hidden = true;
  id("reveal").hidden = false;
  id("info").replaceChildren();
  image.removeAttribute("src");
  id("keys").textContent = queue.length ? "Space 뜻과 읽기 확인" : "";
  if (!queue.length) {
    const heading = id("done").querySelector("h2");
    heading.textContent = round + "회독 완료";
    id("done").querySelector("p").textContent = (wordsMode ? "단어 " : "한자 ") + set.length + (wordsMode ? "개" : "자") + "를 모두 기억했어요.";
    id("next").hidden = !buckets.length;
    heading.focus({ preventScroll: true });
    return;
  }
  glyph.textContent = wordsMode ? queue[0].word : queue[0].ch;
  glyph.style.setProperty("--letters", [...glyph.textContent].length);
  glyph.focus({ preventScroll: true });
}

function number(row) {
  return el("small", "교재 번호 " + row.number);
}
function art() {
  const sources = queue[0].art;
  const anime = toggle.getAttribute("aria-checked") === "true";
  toggle.hidden = !sources.every(Boolean);
  image.src = sources[Number(anime)] || sources.find(Boolean);
  id("art").hidden = false;
}
toggle.onclick = () => {
  toggle.setAttribute("aria-checked", String(toggle.getAttribute("aria-checked") !== "true"));
  art();
};
function reveal() {
  const row = queue[0];
  const info = id("info");
  if (wordsMode) {
    glyph.replaceChildren();
    for (const part of row.ruby?.length ? row.ruby : [{ text: row.word, reading: row.reading }]) {
      if (!part.reading) glyph.append(part.text);
      else {
        const ruby = el("ruby", part.text);
        ruby.append(el("rt", part.reading));
        glyph.append(ruby);
      }
    }
    info.append(el("strong", row.meaning));
    const parts = el("div");
    parts.className = "review-parts";
    for (const { k, hunEum } of row.kanji) {
      const item = el("div");
      const ch = el("b", k);
      ch.lang = "ja";
      item.append(ch, " " + hunEum);
      if (catalog.has(k)) item.append(number(catalog.get(k)));
      parts.append(item);
    }
    info.append(parts);
  } else {
    if (row.art.some(Boolean)) art();
    info.append(el("strong", row.name), number(row));
    for (const { label, value } of parseReadings(row.readings)) {
      const line = el("p", label + "  ");
      const text = el("span", value);
      text.lang = "ja";
      line.append(text);
      info.append(line);
    }
    if (row.help) info.append(el("p", row.help));
  }
  id("answer").hidden = false;
  id("reveal").hidden = true;
  id("keys").textContent = "← 다시 볼게요　→ 알아요";
  glyph.focus({ preventScroll: true });
}
function grade(remembered) {
  const item = queue.shift();
  history.push({ item, remembered });
  if (remembered) known++;
  else queue.push(item);
  show();
}
id("undo").onclick = () => {
  const { item, remembered } = history.pop();
  if (remembered) known--;
  else queue.pop();
  queue.unshift(item);
  show();
};
function exit() {
  id("session").hidden = true;
  form.hidden = false;
  form.querySelector("h1").focus({ preventScroll: true });
}
id("exit").onclick = exit;
id("reveal").onclick = reveal;
id("retry").onclick = () => grade(false);
id("yes").onclick = () => grade(true);
id("repeat").onclick = repeat;
id("next").onclick = nextSet;
id("session").addEventListener("keydown", e => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || !queue.length) return;
  if (e.code === "Space" && e.target === glyph && !id("reveal").hidden) reveal();
  else if (!id("answer").hidden && ["ArrowLeft", "ArrowRight"].includes(e.key)) grade(e.key === "ArrowRight");
  else return;
  e.preventDefault();
});
load(false);
