import { readFileSync } from "node:fs";
import { escapeHtml as escape } from "./html.mjs";
import { guideArtwork } from "./guide-samples.mjs";

export const tips = [
  {
    path: "tips",
    label: "일본어 한자 외우는 법",
    title: "일본어 한자 외우는 법｜그림으로 구별하는 門·問·聞·間",
    description: "물어보는 問과 듣는 聞, 어떻게 구별할까요? 문 안에 입과 귀를 그려 보고, 일본어 단어와 짧은 문장으로 네 글자를 복습해 보세요.",
  },
  {
    path: "tips/onyomi-kunyomi",
    label: "음독과 훈독의 차이",
    title: "일본어 한자 음독과 훈독의 차이｜水·火·木 읽는 법",
    description: "같은 水를 왜 みず와 すい로 읽을까요? 음독과 훈독의 뜻, 단어에서 읽는 법을 찾는 단서와 예외를 예문과 문제로 익혀 보세요.",
  },
  {
    path: "tips/jlpt-n5",
    label: "JLPT N5 한자 연습",
    title: "JLPT N5 한자 연습｜일본어 숫자 1~10과 날짜 읽기",
    description: "一부터 十까지 일본어 숫자와 1~10일의 날짜 읽기를 한눈에 비교해 보세요. 一日의 두 가지 읽기를 구별하고 약속 날짜를 직접 읽어 봐요.",
  },
];

export function tipLinks(current) {
  const links = tips.filter(tip => tip !== current)
    .map(tip => `<a href="/${tip.path}/">${escape(tip.label)}</a>`);
  return `<nav class="study-links" aria-label="일본어 한자 공부">${links.join("\n")}</nav>`;
}

// Render the lesson and its navigation in HTML, including for readers without JavaScript.
export function renderTip(body, path) {
  const current = tips.find(tip => path.replace(/index\.html$/, "") === `/${tip.path}/`);
  if (!current) throw Error("공개 학습 글 경로를 확인하세요. " + path);
  const layout = readFileSync(new URL("../src/tip-layout.html", import.meta.url), "utf8");
  const artwork = body.includes("{{ART:") ? guideArtwork() : null;
  const fields = {
    TITLE: escape(current.title),
    DESCRIPTION: escape(current.description),
    URL: `https://kanjimanabo.com/${current.path}/`,
    CONTENT: body.replace("<!-- study-tip -->", "").replace(/\{\{ART:(.)\}\}/gu, (_, ch) => escape(artwork(ch))),
    LINKS: tipLinks(current),
  };
  return layout.replace(/\{\{(\w+)\}\}/g, (_, key) => fields[key]);
}
