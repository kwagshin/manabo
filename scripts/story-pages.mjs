import { readFileSync } from "node:fs";
import { escapeHtml as e } from "./html.mjs";

const categories = ["JLPT", "학년별"];
const pageHref = story => `/reading/${story.id}/`;

export function readStories() {
  const stories = JSON.parse(readFileSync(new URL("../data/source/stories.json", import.meta.url), "utf8"));
  const seen = new Set();
  for (const story of stories) {
    if (!/^[a-z0-9-]+$/.test(story.id) || seen.has(story.id)) throw Error("독해 글 ID가 잘못되었거나 중복입니다: " + story.id);
    if (!categories.includes(story.category)) throw Error("독해 글 목록에 새 분류를 먼저 추가해 주세요: " + story.category);
    if (!story.versions?.length || story.versions.some(version => !version.body?.trim())) throw Error("독해 본문이 비어 있습니다: " + story.id);
    seen.add(story.id);
  }
  return stories;
}

export function storyList(stories) {
  const groups = categories.map(category => `<h3>${category}</h3>
<ul>${stories.filter(story => story.category === category)
    .map(story => `<li><a href="${pageHref(story)}">${e(story.level)} · ${e(story.title)}</a></li>`).join("")}</ul>`);
  return `<section class="story-list" aria-labelledby="storyListTitle">
<h2 id="storyListTitle">독해 글 목록</h2>
<p>마나보의 독해는 한국어 문장 속에 일본어 한자를 섞어 쓴 창작 글입니다. 운영자가 학년·JLPT 범위의 한자를 넣어 직접 썼습니다. 일본어 원문이나 JLPT 실전 지문이 아니므로, 일본어 읽기는 한자 도감의 읽기와 예시 단어에서 확인해 주세요.</p>
${groups.join("\n")}
</section>`;
}

// Split lines the same way as the interactive reader.
const paragraphs = body => body.trim().split(/\n+/)
  .map(line => `<p${/^[“‘"']/.test(line) ? ' class="story-quote"' : ""}>${e(line)}</p>`).join("\n");

export function storyPages(stories) {
  return stories.map((story, index) => {
    const pager = [[stories[index - 1], "prev", "← 이전 글 · ", ""], [stories[index + 1], "next", "다음 글 · ", " →"]]
      .filter(([other]) => other)
      .map(([other, rel, before, after]) => `<a href="${pageHref(other)}" rel="${rel}">${before}${e(other.title)}${after}</a>`);
    const versions = story.versions.map(version =>
      `${story.versions.length > 1 ? `<h2>${e(version.label)}</h2>` : ""}${paragraphs(version.body)}`).join("\n");
    return {
      path: pageHref(story).slice(1, -1), title: `${story.title} | ${story.level} 한자 독해`,
      description: `${story.level} 한자를 한국어 문장에 섞어 쓴 창작 독해 「${story.title}」의 전문입니다. 문맥으로 한자의 뜻을 떠올리며 읽어 보세요.`,
      back: '<a href="/reading/">← 독해로</a>',
      body: `<article class="story-page">
<p class="info-meta">${e(story.category)} · ${e(story.level)}</p>
<h1>${e(story.title)}</h1>
<p class="info-note">한국어 문장에 일본어 한자를 섞어 쓴 창작 학습 글입니다.</p>
<p><a href="/reading/?story=${encodeURIComponent(story.id)}">한자를 누르며 읽기</a></p>
<div class="story-copy">${versions}</div>
<nav class="story-pager" aria-label="이전·다음 독해 글">${pager.join("\n")}</nav>
</article>`,
    };
  });
}
