import { test, expect } from "@playwright/test";

import { testAccessCode as accessCode } from "../admission-fixture.js";
const purchaseFormUrl = "https://docs.google.com/forms/d/e/1FAIpQLSdg95mGMGIhPD8eBTFfvzsqKIOWj8OnEGpgFCT-FYPNEVAKyw/viewform";
const learningPaths = ["/kanji/", "/kanji/%E6%9C%A8/", "/kanji/compare/trees/", "/learn/", "/learn/choice/", "/learn/words/", "/learn/review/", "/learn/game/", "/reading/", "/reading/story-1/"];
const openPaths = ["/about/", "/privacy-policy/", "/copyright/", "/contact/"];

async function prepare(page, { consent = true } = {}) {
  if (consent) await page.addInitScript(() => {
    if (window === window.top) localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() }));
  });
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
}

const codeInput = page => page.getByRole("textbox", { name: "웹사이트 접속 코드", exact: true });
const enter = page => page.getByRole("button", { name: "입장하기" });
const status = page => page.locator("[data-code-status]");
const purchase = page => page.getByRole("link", { name: "구매하기", exact: true });
const endPurchase = page => page.getByRole("link", { name: "PDF 책 + 웹 이용권 구매하기", exact: true });
const purchaseLinks = page => purchase(page).or(endPurchase(page));
const footerLinks = page => page.locator("footer .footer-links");
const footerLabels = ["홈", "이용 가이드", "사이트 소개", "개인정보처리방침", "저작권 및 이용 안내", "문의하기", "후원하기"];
const fontSize = locator => locator.evaluate(element => parseFloat(getComputedStyle(element).fontSize));

test.describe("a device that has not entered the code", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const width of [320, 390, 1280]) test(`the guide puts code entry and book details first, then learning and web help at ${width}px`, async ({ page }, testInfo) => {
    await prepare(page);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.addInitScript(() => {
      if (window === window.top) localStorage.setItem("manabo-theme-v1", "light");
    });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://kanjimanabo.com/");
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "https://kanjimanabo.com/");
    await expect(page.locator('meta[name="google-adsense-account"], script[src*="googlesyndication"], ins.adsbygoogle')).toHaveCount(0);
    const main = page.getByRole("main");
    const entry = main.getByRole("region", { name: "구매자 입장과 책 구매" });
    const contents = main.getByRole("navigation", { name: "가이드 목차" });
    const heading = page.getByRole("heading", { level: 1 });
    const webGuide = page.getByRole("heading", { level: 2, name: /웹에서 찾아보고,\s*배운 한자를 복습해요/ });
    const bookHeading = entry.getByRole("heading", { name: "학습 패키지", exact: true });
    await expect(bookHeading).toBeVisible();
    const price = entry.locator(".guide-book-price");
    await expect(price).toHaveText("19,000원");
    await expect(price).toHaveCSS("color", "rgb(24, 24, 23)");
    const listPrice = entry.locator(".guide-book-list-price");
    await expect(listPrice).toHaveText("32,000원");
    await expect(listPrice).toHaveCSS("text-decoration-line", "line-through");
    await expect(entry.locator(".guide-book-discount")).toHaveText("41% 할인");
    await expect(price).toHaveCSS("font-weight", await bookHeading.evaluate(element => getComputedStyle(element).fontWeight));
    expect(await fontSize(price)).toBeGreaterThan(await fontSize(bookHeading));
    await expect(entry.getByRole("listitem")).toHaveText([
      "PDF 책 + 웹 접속 코드", "책, 총 622쪽(N5~N1)", "웹사이트, 한자 도감", "웹사이트, 학습 콘텐츠",
    ]);
    await expect(main.getByText(/가격 미정|판매처.*준비 중/)).toHaveCount(0);
    await expect(heading).toHaveText(/아낌없이 쓰고,\s*그림으로 기억하는 일본어 한자/);
    await expect(webGuide).toBeVisible();
    const webLead = page.locator("#web-guide .guide-lead");
    await expect(webLead).toHaveText(/한자 도감에서는 JLPT 급수나 획수로 글자를 찾아 뜻과 읽기를 볼 수 있어요\.\s*한자 학습에서는 사지선다·단어·독해로 배운 글자를 다시 꺼내 봐요\./);
    await expect(webLead.locator("br")).toHaveCount(1);
    const studyLead = page.locator("#study-intro .guide-lead");
    await expect(studyLead).toHaveText(/일본 상용한자 2,136자를 JLPT 순서로 정리했어요\.\s*PDF에 마음껏 써 보고, 막히는 글자는 눌러서 웹에서 이어 보세요\./);
    await expect(studyLead.locator("br")).toHaveCount(1);
    await expect(main.locator("#guide-examples-title")).toHaveText(/한 글자에서 다음 글자로,\s*그림으로 이어서 기억해요/);
    await expect(main.locator("#guide-examples .guide-lead")).toHaveText(/같은 조각이 들어간 한자끼리 이어 보면, 모양이 그림으로 남아요\.\s*나머지 글자들은 한자 도감에서 기다리고 있어요\./);
    await expect(page.getByRole("heading", { name: "학습 방법" })).toHaveCount(0);
    await expect(page.locator(".site-header .brand-subtitle")).toHaveText("그림으로 배우는 일본어 한자");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(241, 241, 241)");
    await expect(main).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(main).toHaveCSS("border-top-width", "1px");
    await expect(entry).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(entry).toHaveCSS("border-width", "1px");
    await expect(entry).toHaveCSS("border-radius", "16px");
    await expect(contents).toHaveCount(0);
    await expect(main.locator("#web-guide")).toHaveCSS("border-top-width", "0px");
    await expect(main.locator(".guide-buy-end")).toHaveCSS("border-top-width", "0px");
    await expect(entry.getByText(/아직 책이 없으신가요\?|어떤 책인지 먼저 볼래요/)).toHaveCount(0);
    await expect(entry.locator(".guide-entry-arrow, .guide-study-arrow")).toHaveCount(0);
    const bookPreview = main.getByRole("region", { name: "표지부터 학습 페이지까지" });
    const bookPages = bookPreview.getByRole("list", { name: "PDF 책 미리보기" });
    await expect(bookPages.getByRole("listitem")).toHaveText(
      [1, 3, 4, 5, 22, 34, 73, 84].map(pageNumber => `PDF ${pageNumber}쪽`)
    );
    await expect(bookPreview.getByRole("button")).toHaveCount(0);
    await expect(bookPages.getByRole("link")).toHaveCount(0);
    await expect(bookPages).toHaveCSS("scrollbar-width", "none");
    await expect(bookPreview.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "PDF 5쪽");
    await expect(bookPages).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    expect(await bookPages.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
    const paperSizes = await bookPages.evaluate(track => ({
      width: track.querySelector("img").getBoundingClientRect().width,
      previous: Math.min(track.clientWidth * 0.63, 405),
    }));
    expect(paperSizes.width).toBeCloseTo(paperSizes.previous * 0.8, 0);

    const gaps = await main.evaluate(element => {
      const box = selector => element.querySelector(selector).getBoundingClientRect();
      const gap = (above, below) => box(below).top - box(above).bottom;
      return {
        study: gap(".guide-entry", "#study-intro .guide-section-label"),
        web: gap("#study-intro .guide-video", "#web-guide .guide-section-label"),
        finalPurchase: gap("#guide-book-preview", ".guide-buy-end .guide-button"),
        finalPurchaseAfter: box(".guide-buy-end").bottom - box(".guide-buy-end .guide-button").bottom,
        content: [
          gap("#study-intro .guide-section-label", "#guide-title"),
          gap("#guide-title", "#study-intro .guide-lead"),
          gap("#study-intro .guide-lead", ".guide-steps"),
          gap(".guide-steps", "#study-intro .guide-video"),
          gap("#web-guide .guide-section-label", "#web-guide-title"),
          gap("#web-guide-title", "#web-guide .guide-lead"),
          gap("#web-guide .guide-lead", ".guide-web-features"),
          gap(".guide-web-features", "#web-guide .guide-video"),
        ],
      };
    });
    const previousStudyGap = Math.min(129, Math.max(78, 27 + width * 0.078));
    expect(gaps.study).toBeCloseTo(previousStudyGap * 2 / 3, 0);
    expect(gaps.web).toBeCloseTo(previousStudyGap / 2, 0);
    expect(gaps.finalPurchase).toBeCloseTo(previousStudyGap * 2 / 3, 0);
    expect(gaps.finalPurchaseAfter).toBeCloseTo(gaps.finalPurchase, 0);
    expect(Math.max(...gaps.content)).toBeLessThan(gaps.web);

    const form = entry.locator(".guide-code-form");
    const bookOffer = entry.locator(".guide-purchase");
    const [formBox, bookBox] = await Promise.all([form.boundingBox(), bookOffer.boundingBox()]);
    expect(formBox.width).toBeCloseTo(bookBox.width, 0);
    if (width <= 600) {
      expect(bookBox.x).toBe(formBox.x);
      expect(bookBox.y).toBeGreaterThan(formBox.y + formBox.height);
      await expect(bookOffer).toHaveCSS("border-top-width", "1px");
    } else {
      expect(bookBox.x).toBeGreaterThan(formBox.x + formBox.width);
      expect(bookBox.y).toBe(formBox.y);
      expect(await entry.evaluate(element => getComputedStyle(element, "::before").width)).toBe("1px");
    }
    const bookFacts = bookOffer.locator(".guide-book-facts");
    await expect(bookFacts).toHaveCSS("text-align", "start");
    await expect(bookFacts).toHaveCSS("row-gap", width <= 390 ? "4px" : "6px");
    await expect(bookFacts).toHaveCSS("color", "rgb(24, 24, 23)");
    for (const fact of await bookFacts.getByRole("listitem").all()) {
      await expect(fact).toHaveCSS("font-weight", "450");
      expect(await fact.evaluate(element => {
        const { lineHeight, fontSize } = getComputedStyle(element);
        return parseFloat(lineHeight) / parseFloat(fontSize);
      })).toBeCloseTo(1.35, 2);
    }
    const [pdfIcon, pagesIcon, catalogIcon, learningIcon] = await bookFacts.locator("svg").evaluateAll(icons =>
      icons.map(icon => icon.getBoundingClientRect().left)
    );
    expect(pdfIcon).toBe(pagesIcon);
    expect(catalogIcon).toBe(learningIcon);
    for (const label of await page.locator(".guide-section-label").all()) {
      await expect(label).toHaveCSS("color", "rgb(188, 0, 45)");
      await expect(label).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      expect(await fontSize(label)).toBeCloseTo(width === 1280 ? 18 : 13.5);
      const gap = await label.evaluate(element =>
        element.nextElementSibling.getBoundingClientRect().top - element.getBoundingClientRect().bottom
      );
      expect(gap).toBeCloseTo(9, 0);
    }
    for (const lead of [studyLead, webLead]) {
      expect(await fontSize(lead)).toBeCloseTo(width === 1280 ? 16.2 : 13.5);
    }
    const codeLabel = entry.locator('label[for="access-code"]');
    await expect(codeLabel).toHaveText("웹사이트 접속 코드");
    await expect(codeLabel).toBeVisible();
    const labelBox = await codeLabel.boundingBox();
    const fieldBox = await entry.locator(".guide-code-field").boundingBox();
    expect(labelBox.y + labelBox.height).toBeLessThan(fieldBox.y);
    const bookHeadingBox = await bookHeading.boundingBox();
    if (width > 600) expect(bookHeadingBox.y).toBeCloseTo(labelBox.y, 0);
    for (const title of await main.locator(".guide-heading :is(h1, h2)").all()) {
      await expect(title).toHaveCSS("font-weight", "700");
      expect(await fontSize(title)).toBeCloseTo((width === 1280 ? 52.2 : 27) * 0.9);
      const lineHeight = await title.evaluate(element => {
        const style = getComputedStyle(element);
        return parseFloat(style.lineHeight) / parseFloat(style.fontSize);
      });
      expect(lineHeight).toBeGreaterThan(1.3);
    }
    await expect(page.locator("main")).not.toContainText(/2,324|2324/);
    const hint = entry.locator("#access-code-hint");
    const hintText = "학습 패키지 구매 후, PDF 책 2쪽에 있는 접속 코드를 넣어 주세요";
    await expect(entry.locator("#access-code-help")).toHaveCount(0);
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText(hintText);
    await expect(hint).toHaveCSS("color", "rgb(112, 112, 112)");
    await expect(hint).toHaveCSS("white-space", "normal");
    await expect(hint).toHaveCSS("overflow-x", "hidden");
    await expect(codeInput(page)).toHaveAccessibleDescription(hintText);
    await expect(codeInput(page)).toHaveCSS("padding-inline-start", width === 1280 ? "20px" : "16px");
    await expect(codeInput(page)).toHaveCSS("background-color", "rgb(248, 248, 248)");
    const hintFits = await hint.evaluate(element => {
      const text = document.createRange();
      text.selectNodeContents(element);
      const box = text.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      return box.left >= bounds.left && box.right <= bounds.right
        && box.top >= bounds.top && box.bottom <= bounds.bottom;
    });
    expect(hintFits).toBe(true);
    const [inputBox, enterBox, buyButtonBox] = await Promise.all([
      codeInput(page).boundingBox(), enter(page).boundingBox(), purchase(page).boundingBox(),
    ]);
    expect(inputBox.height).toBe(width === 1280 ? 56 : 52);
    await expect(codeInput(page)).toHaveCSS("border-top-width", "1px");
    await expect(codeInput(page)).toHaveCSS("box-shadow", "none");
    const controlGap = enterBox.y - (inputBox.y + inputBox.height);
    expect(controlGap).toBeCloseTo(10, 0);
    const centerX = box => box.x + box.width / 2;
    expect(centerX(inputBox)).toBeCloseTo(centerX(formBox), 0);
    const factsBox = await bookFacts.boundingBox();
    expect(bookHeadingBox.y + bookHeadingBox.height).toBeLessThan(factsBox.y);
    const [pdf, pages, catalogFact, learningFact] = await Promise.all(
      (await bookFacts.getByRole("listitem").all()).map(item => item.boundingBox())
    );
    expect(pdf.x).toBe(pages.x);
    expect(catalogFact.x).toBe(learningFact.x);
    expect(catalogFact.x).toBeGreaterThan(pdf.x);
    expect(pdf.y).toBe(catalogFact.y);
    expect(pages.y).toBe(learningFact.y);
    if (width <= 600) {
      expect(buyButtonBox.y).toBeGreaterThan(factsBox.y + factsBox.height);
      expect(buyButtonBox.x).toBeCloseTo(factsBox.x, 0);
      expect(buyButtonBox.width).toBeCloseTo(factsBox.width, 0);
    } else {
      expect(bookHeadingBox.x).toBeCloseTo(buyButtonBox.x, 0);
      expect(factsBox.x).toBeCloseTo(buyButtonBox.x, 0);
      expect(labelBox.x).toBeCloseTo(inputBox.x, 0);
      const sharedRowBottom = factsBox.y + Math.max(factsBox.height, inputBox.height);
      expect(inputBox.y + inputBox.height).toBeCloseTo(sharedRowBottom, 0);
      expect(buyButtonBox.y).toBeCloseTo(enterBox.y, 0);
      expect(buyButtonBox.width).toBeCloseTo(enterBox.width, 0);
      expect(buyButtonBox.height).toBeCloseTo(enterBox.height, 0);
    }
    expect(Math.abs(inputBox.x - enterBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(enterBox.width - inputBox.width)).toBeLessThanOrEqual(1);
    await codeInput(page).click();
    await expect(codeInput(page)).toHaveCSS("outline-color", "rgb(112, 112, 112)");
    await expect(codeInput(page)).toHaveCSS("outline-offset", "-2px");
    await codeInput(page).blur();

    const order = [entry, heading, page.locator(".guide-steps"), webGuide, main.locator("#guide-examples"), bookPreview, endPurchase(page)];
    const tops = [];
    for (const locator of order) tops.push((await locator.boundingBox()).y);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));

    await expect(enter(page)).toHaveCSS("background-color", "rgb(188, 0, 45)");
    await expect(purchaseLinks(page)).toHaveCount(2);
    for (const link of await purchaseLinks(page).all()) {
      await expect(link).toHaveAttribute("href", purchaseFormUrl);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveCSS("background-color", "rgb(188, 0, 45)");
      await expect(link).toHaveCSS("color", "rgb(255, 255, 255)");
      await expect(link).toHaveCSS("text-decoration-line", "none");
      const labelFits = await link.evaluate(element => {
        const label = document.createRange();
        label.selectNodeContents(element);
        const text = label.getBoundingClientRect();
        const bounds = element.getBoundingClientRect();
        return text.left > bounds.left && text.right < bounds.right;
      });
      expect(labelFits).toBe(true);
    }
    await expect(entry.getByRole("link")).toHaveText(["구매하기"]);
    const actions = main.locator("#free-sample.guide-buy-end");
    await expect(actions.getByRole("link")).toHaveText(["무료 샘플 먼저 보기", "PDF 책 + 웹 이용권 구매하기"]);
    const sample = actions.getByRole("link", { name: "무료 샘플 먼저 보기" });
    await expect(sample).toHaveAttribute("href", "https://drive.google.com/file/d/16mbLpf9oOaxMjWtdHry1Ll2Q3TNV3Nnv/view?usp=sharing");
    await expect(sample).toHaveAttribute("target", "_blank");
    await expect(sample).toHaveAttribute("rel", "noopener noreferrer");
    await expect(purchase(page)).not.toHaveCSS("box-shadow", "none");
    await expect(sample).toHaveCSS("box-shadow", "none");
    await expect(endPurchase(page)).toHaveCSS("box-shadow", "none");
    const sampleBox = await sample.boundingBox();
    const buyBox = await endPurchase(page).boundingBox();
    expect(sampleBox.x + sampleBox.width).toBeLessThan(buyBox.x);
    expect(sampleBox.y).toBeCloseTo(buyBox.y, 0);
    expect(sampleBox.height).toBeCloseTo(buyBox.height, 0);
    const priceBox = await price.boundingBox();
    expect((await listPrice.boundingBox()).y).toBeGreaterThan(priceBox.y + priceBox.height);
    expect(priceBox.x).toBeGreaterThan(bookHeadingBox.x + bookHeadingBox.width);
    expect(priceBox.x + priceBox.width).toBeCloseTo(bookBox.x + bookBox.width, 0);
    const entryBottomGap = await entry.evaluate(element => {
      const lastContent = Math.max(...Array.from(element.children, child => child.getBoundingClientRect().bottom));
      const style = getComputedStyle(element);
      return element.getBoundingClientRect().bottom - lastContent
        - parseFloat(style.paddingBlockEnd) - parseFloat(style.borderBlockEndWidth);
    });
    expect(entryBottomGap).toBeCloseTo(0, 0);
    const introVideo = main.locator("#study-intro iframe");
    const webVideo = main.locator("#guide-web-video iframe");
    await expect(main.locator("iframe")).toHaveCount(2);
    await expect(introVideo).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/Slj7vDIhslU");
    await expect(webVideo).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/lDpCVK0KJD8");
    for (const video of [introVideo, webVideo]) {
      const { width, height } = await video.boundingBox();
      expect(width / height).toBeCloseTo(16 / 9, 2);
    }
    await expect(page.getByRole("textbox", { name: /이메일|아이디/ })).toHaveCount(0);

    const stepLabels = main.locator(".guide-step-label");
    await expect(stepLabels).toHaveText(["PDF에 쓰면서 외우기", "한자 도감에서 찾아보기", "한자 학습에서 복습하기"]);
    const stepGeometry = await main.locator(".guide-steps").evaluate(steps => ({
      width: steps.getBoundingClientRect().width,
      sectionWidth: steps.parentElement.getBoundingClientRect().width,
      lineHeight: getComputedStyle(steps.firstElementChild, "::after").height,
    }));
    expect(stepGeometry.lineHeight).toBe("1px");
    if (width === 1280) expect(stepGeometry.width).toBeLessThan(stepGeometry.sectionWidth * 0.85);
    for (const label of await stepLabels.all()) await expect(label).toHaveCSS("font-weight", "500");
    const stepNumbers = main.locator(".guide-step-number");
    await expect(stepNumbers).toHaveText(["1", "2", "3"]);
    for (const number of await stepNumbers.all()) {
      await expect(number).toHaveCSS("background-color", "rgb(188, 0, 45)");
      await expect(number).toHaveCSS("color", "rgb(255, 255, 255)");
    }
    const [firstStep, secondStep, thirdStep] = await stepNumbers.evaluateAll(items =>
      items.map(item => {
        const box = item.getBoundingClientRect();
        return { left: box.left, top: box.top };
      })
    );
    expect(firstStep.left).toBeLessThan(secondStep.left);
    expect(secondStep.left).toBeLessThan(thirdStep.left);
    expect(firstStep.top).toBe(thirdStep.top);
    const features = main.locator(".guide-web-features");
    const catalog = features.getByRole("button", { name: "한자 도감 안내 영상 보기" });
    const study = features.getByRole("button", { name: "한자 학습 안내 영상 보기" });
    const [catalogBox, studyBox] = await Promise.all([catalog.boundingBox(), study.boundingBox()]);
    if (width <= 600) {
      expect(catalogBox.x).toBe(studyBox.x);
      expect(studyBox.y).toBeCloseTo(catalogBox.y + catalogBox.height - 1, 0);
    } else {
      expect(catalogBox.y).toBe(studyBox.y);
      expect(studyBox.x).toBeCloseTo(catalogBox.x + catalogBox.width - 1, 0);
    }
    for (const card of [catalog, study]) {
      const title = card.locator(".guide-web-feature-name");
      const action = card.locator(".guide-web-feature-action");
      await expect(action).toHaveText("안내 영상 보기");
      await expect(action.locator('svg[aria-hidden="true"]')).toBeVisible();
      const [titleBox, actionBox] = await Promise.all([title.boundingBox(), action.boundingBox()]);
      expect(actionBox.x).toBeGreaterThan(titleBox.x + titleBox.width);
      expect(actionBox.y + actionBox.height / 2).toBeCloseTo(titleBox.y + titleBox.height / 2, 0);
    }
    await expect(features.locator(".guide-web-feature-description")).toHaveText([
      "검색 한 번이면 그림, 획순, 읽는 법이 나와요.",
      "문제와 독해로 복습하고, 한자 별길로 이어진 한자도 만나 보세요.",
    ]);
    await expect(catalog).toHaveAttribute("aria-pressed", "true");
    await expect(catalog).toHaveCSS("background-color", "rgb(188, 0, 45)");
    await expect(study).toHaveAttribute("aria-pressed", "false");
    if (width === 1280) {
      await study.hover();
      await expect(study).toHaveCSS("border-right-color", "rgb(188, 0, 45)");
      await expect(study).not.toHaveCSS("border-top-right-radius", "0px");
    }
    await study.locator(".guide-web-feature-description").click();
    await expect(catalog).toHaveAttribute("aria-pressed", "false");
    await expect(study).toHaveAttribute("aria-pressed", "true");
    await expect(study).toHaveCSS("background-color", "rgb(188, 0, 45)");
    await expect(study.locator(".guide-web-feature-description")).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(webVideo).toHaveAttribute("title", "한자 학습 안내 영상");
    await expect(webVideo).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/xyII0HHU6z8");
    await catalog.press("Enter");
    await expect(webVideo).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/lDpCVK0KJD8");

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`guide-${width}.png`), fullPage: true });
    if (width === 1280) {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      const bottomActions = [sample, endPurchase(page)];
      for (const button of [enter(page), purchase(page), ...bottomActions]) {
        const shadow = await button.evaluate(element => getComputedStyle(element).boxShadow);
        await button.hover();
        await expect(button).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -3)");
        if (bottomActions.includes(button)) await expect(button).toHaveCSS("box-shadow", "none");
        else await expect(button).not.toHaveCSS("box-shadow", shadow);
        await page.mouse.move(0, 0);
        await expect(button).toHaveCSS("transform", "none");
      }
      const marker = main.locator(".guide-step-marker").nth(1);
      const number = stepNumbers.nth(1);
      const label = stepLabels.nth(1);
      await marker.hover();
      await expect(number).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -3)");
      await expect(label).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -3)");
      await expect(stepNumbers.first()).toHaveCSS("transform", "none");
      await page.mouse.move(0, 0);
      await expect(number).toHaveCSS("transform", "none");
      await expect(label).toHaveCSS("transform", "none");

      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const button of [enter(page), purchase(page)]) {
        await button.hover();
        await expect(button).toHaveCSS("transform", "none");
      }
      await marker.hover();
      await expect(number).toHaveCSS("transform", "none");
      await expect(label).toHaveCSS("transform", "none");
    }
    expect(errors).toEqual([]);
  });

  test("deep section links, dark mode and back to top work without losing the PDF return address", async ({ page }) => {
    await prepare(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: "light" });
    const entryUrl = "/?next=" + encodeURIComponent("/kanji/木/?jlpt=N5#strokes");
    await page.goto(entryUrl);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
    await expect(page.locator("#study-intro h1")).toHaveCSS("color", "rgb(245, 245, 245)");
    await expect(purchase(page)).toHaveCSS("background-color", "rgb(188, 0, 45)");
    await expect(codeInput(page)).toHaveCSS("background-color", "rgb(32, 32, 32)");
    await expect(page.locator(".guide-book-facts")).toHaveCSS("color", "rgb(245, 245, 245)");
    await expect(page.locator(".guide-book-price")).toHaveCSS("color", "rgb(245, 245, 245)");
    for (const number of await page.locator(".guide-step-number").all()) {
      await expect(number).toHaveCSS("background-color", "rgb(188, 0, 45)");
      await expect(number).toHaveCSS("color", "rgb(255, 255, 255)");
    }
    await page.goto(entryUrl + "#study-intro");
    await expect(page).toHaveURL(entryUrl + "#study-intro");
    await expect(page.locator("#guide-title")).toBeInViewport();
    await page.goto(entryUrl + "#web-guide");
    await expect(page).toHaveURL(entryUrl + "#web-guide");
    await expect.poll(() => page.locator("#web-guide").evaluate(element => Math.abs(element.getBoundingClientRect().top))).toBeLessThanOrEqual(1);
    await expect(page.locator(".guide-web-feature[aria-pressed='false'] .guide-web-feature-action svg")).toHaveCSS("color", "rgb(248, 36, 45)");

    const topLink = page.getByRole("link", { name: "페이지 맨 위로 이동" });
    await expect(topLink).toBeVisible();
    await topLink.click();
    await expect(page).toHaveURL(entryUrl + "#guide-start");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("offscreen headings gently rise when scrolling into view from either direction", async ({ page }) => {
    await prepare(page);
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" });
    await page.goto("/");

    const headings = page.locator(".guide-heading");
    const headingGroups = await headings.all();
    const scrollToHeading = (heading, viewportFraction) => heading.evaluate((element, fraction) => {
      const top = window.scrollY + element.getBoundingClientRect().top;
      window.scrollTo({ top: top - innerHeight * fraction, behavior: "instant" });
    }, viewportFraction);

    for (const heading of headingGroups) {
      const title = heading.getByRole("heading");
      await expect(heading).toHaveAttribute("data-reveal-pending", "");
      await expect(title).toHaveCSS("opacity", "0");
      await expect(title).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 24)");
      await scrollToHeading(heading, 0.9);
      await expect(heading).toHaveAttribute("data-reveal-pending", "");
      await title.evaluate(element => {
        element.addEventListener("transitionstart", event => {
          if (event.propertyName === "transform") {
            element.dataset.observedReveals = String(Number(element.dataset.observedReveals || 0) + 1);
          }
        });
      });
      await scrollToHeading(heading, 0.65);
      await expect(title).toHaveAttribute("data-observed-reveals", "1");
      await expect(heading).not.toHaveAttribute("data-reveal-pending");
      await expect(title).toHaveCSS("opacity", "1");
    }
    for (const heading of [...headingGroups].reverse()) {
      const title = heading.getByRole("heading");
      await heading.evaluate(element => {
        const bottom = window.scrollY + element.getBoundingClientRect().bottom;
        window.scrollTo({ top: bottom + 16, behavior: "instant" });
      });
      await expect(heading).toHaveAttribute("data-reveal-pending", "");
      await expect(title).toHaveCSS("opacity", "0");
      await scrollToHeading(heading, 0.25);
      await expect(title).toHaveAttribute("data-observed-reveals", "2");
      await expect(title).toHaveCSS("opacity", "1");
    }

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(headings.last()).toHaveAttribute("data-reveal-pending", "");
    await scrollToHeading(headings.last(), 0.65);
    await expect(headings.last().getByRole("heading")).toHaveAttribute("data-observed-reveals", "3");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(page.locator("[data-reveal-pending]")).toHaveCount(0);
  });

  test("the root shows the guide on a first visit and sends a returning visit straight to the catalog", async ({ page }) => {
    await prepare(page);
    const destinations = [];
    page.on("request", request => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) destinations.push(new URL(request.url()).pathname);
    });

    await page.goto("/", { waitUntil: "commit" });
    await expect(page).toHaveURL("/");
    await expect(codeInput(page)).toBeVisible();
    expect(destinations).toEqual(["/"]);
    await expect(footerLinks(page)).toBeHidden();

    const guideTab = await page.context().newPage();
    await prepare(guideTab);
    await guideTab.goto("/guide/");
    await expect(footerLinks(guideTab)).toBeHidden();

    const confirmations = [];
    await page.exposeFunction("recordEntryConfirmation", confirmation => confirmations.push(confirmation));
    await status(page).evaluate(element => {
      new MutationObserver(() => {
        if (element.textContent === "확인했어요. 이동합니다.") {
          window.recordEntryConfirmation(getComputedStyle(element).textAlign);
        }
      }).observe(element, { childList: true });
    });
    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect.poll(() => confirmations).toEqual(["center"]);
    await expect(page).toHaveURL(/\/kanji\/$/);
    await expect(page.getByRole("heading", { name: "한자 도감", exact: true })).toBeVisible();
    await expect(footerLinks(page).getByRole("link")).toHaveText(footerLabels);
    await expect(footerLinks(guideTab).getByRole("link")).toHaveText(footerLabels);
    await guideTab.close();

    destinations.length = 0;
    await page.goto("/", { waitUntil: "commit" });
    await expect(page).toHaveURL(/\/kanji\/$/);
    await expect(page.getByRole("heading", { name: "한자 도감", exact: true })).toBeVisible();
    expect(destinations).toEqual(["/", "/kanji/"]);
  });

  test("a historical home bookmark still returns to the original kanji after entry", async ({ page }) => {
    await prepare(page);
    const fragment = "#kanji=%E6%9C%A8";
    await page.goto("/" + fragment, { waitUntil: "commit" });
    await expect(page).toHaveURL("/?next=" + encodeURIComponent("/kanji/" + fragment));
    await expect(codeInput(page)).toBeVisible();

    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(page).toHaveURL(/\/kanji\/%E6%9C%A8\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("木");
  });

  test("every learning page sends the visitor to the guide; the guide and policy pages stay open", async ({ page }) => {
    await prepare(page);
    for (const path of learningPaths) {
      await page.goto(path);
      await expect(page, path).toHaveURL("/?next=" + encodeURIComponent(path));
      await expect(codeInput(page)).toBeVisible();
    }
    for (const path of openPaths) {
      await page.goto(path);
      await expect(footerLinks(page)).toBeHidden();
      await expect(page, path).toHaveURL(new RegExp(path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "$"));
    }
  });

  test("a visitor can switch preview art without opening a character before entry", async ({ page }) => {
    await prepare(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const destinations = [];
    page.on("request", request => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) destinations.push(new URL(request.url()).pathname);
    });
    await page.goto("/");

    const examples = page.locator("#guide-examples");
    const grid = examples.getByRole("list", { name: "한자 그림 예시" });
    const cards = grid.locator(".guide-sample-card");
    await expect(cards).toHaveCount(12);
    await expect(examples.getByRole("heading", { level: 3 })).toHaveCount(0);
    const tracks = await grid.evaluate(element => {
      const style = getComputedStyle(element);
      return { columns: style.gridTemplateColumns.split(" "), rows: style.gridTemplateRows.split(" ") };
    });
    expect(tracks.columns).toHaveLength(4);
    expect(tracks.rows).toHaveLength(3);
    await expect(grid).toHaveCSS("row-gap", "16px");
    await expect(grid).toHaveCSS("column-gap", "16px");
    await expect(examples.locator("a[href^='/kanji/']")).toHaveCount(0);
    await cards.first().hover();
    await expect(cards.first()).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -3)");
    await expect(cards.first()).not.toHaveCSS("box-shadow", "none");
    await cards.first().click();
    await cards.last().click();
    await expect(page).toHaveURL("/");
    expect(destinations).toEqual(["/"]);

    const toggle = examples.getByRole("switch", { name: "애니 그림 보기" });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await expect(examples.locator(".guide-sample-tcg").first()).toHaveCSS("opacity", "1");
    await expect(examples.getByRole("link")).toHaveCount(0);
    expect(destinations).toEqual(["/"]);
  });

  test("the book preview advances one page and pauses for manual navigation", async ({ page }) => {
    await prepare(page);
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/guide/");

    const preview = page.getByRole("region", { name: "표지부터 학습 페이지까지" });
    const track = preview.getByRole("list", { name: "PDF 책 미리보기" });
    const current = track.locator("[data-current]");
    const progress = preview.getByRole("progressbar");
    await expect(current).toHaveAttribute("data-book-page", "5");
    await expect(progress).toHaveAttribute("aria-valuenow", "4");
    await expect.poll(() => track.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      const selected = element.querySelector("[data-current]").getBoundingClientRect();
      return Math.abs(selected.x + selected.width / 2 - bounds.x - bounds.width / 2);
    })).toBeLessThan(1.5);
    await track.evaluate(element => {
      window.scrollTo({ top: scrollY + element.getBoundingClientRect().top - 150, behavior: "instant" });
    });
    await expect(current).toHaveAttribute("data-book-page", "22", { timeout: 3500 });
    await expect(progress).toHaveAttribute("aria-valuenow", "5");
    await track.focus();
    await track.press("ArrowRight");
    await expect(current).toHaveAttribute("data-book-page", "34");
    await expect(progress).toHaveAttribute("aria-valuenow", "6");
    await expect(current).toHaveCSS("opacity", "1");
    await expect(track.locator('[data-book-page="22"]')).toHaveCSS("opacity", "0.56");

    await track.press("ArrowRight");
    await expect(current).toHaveAttribute("data-book-page", "73");
    await track.evaluate(element => {
      const page = element.querySelector('[data-book-page="22"]');
      element.scrollTo({ left: page.offsetLeft - element.firstElementChild.offsetLeft, behavior: "instant" });
    });
    await expect(current).toHaveAttribute("data-book-page", "22");
    await expect(progress).toHaveAttribute("aria-valuetext", "PDF 22쪽");
    await expect(current.getByRole("img")).toHaveAttribute("src", "/images/book-preview/page-022.webp");
    await expect.poll(() => current.getByRole("img").evaluate(image => image.naturalWidth)).toBe(2481);
    await track.evaluate(element => element.blur());
    await expect(current).toHaveAttribute("data-book-page", "34", { timeout: 4500 });
  });

  test("dragging the PDF pages with a mouse snaps to the nearest page in either direction", async ({ page }) => {
    await prepare(page);
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.goto("/guide/");

    const preview = page.locator("#guide-book-preview");
    const track = preview.getByRole("list", { name: "PDF 책 미리보기" });
    const progress = preview.getByRole("progressbar");
    await expect(progress).toHaveAttribute("aria-valuetext", "PDF 5쪽");
    await track.scrollIntoViewIfNeeded();
    const bounds = await track.boundingBox();
    const distance = await track.evaluate(element =>
      (element.children[1].offsetLeft - element.children[0].offsetLeft) * 0.8
    );
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + 80;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - distance, y, { steps: 6 });
    await expect(track).toHaveAttribute("data-dragging", "");
    await page.mouse.move(x - distance, bounds.y - 4);
    await page.mouse.up();
    await expect(track).not.toHaveAttribute("data-dragging");
    await expect(progress).toHaveAttribute("aria-valuetext", "PDF 22쪽");

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + distance, y, { steps: 6 });
    await page.mouse.up();
    await expect(progress).toHaveAttribute("aria-valuetext", "PDF 5쪽");
  });

  for (const width of [390, 1280]) test("a PDF link visitor sees empty and wrong-code guidance before entering at " + width + "px", async ({ page }, testInfo) => {
    await prepare(page);
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/kanji/%E6%9C%A8/");
    await expect(page).toHaveURL(/\/\?next=%2Fkanji%2F%25E6%259C%25A8%2F$/);

    await enter(page).click();
    await expect(status(page)).toHaveText("접속 코드를 입력해 주세요.");
    await expect(codeInput(page)).toHaveAttribute("aria-invalid", "true");
    await expect(codeInput(page)).toHaveCSS("border-color", "rgb(188, 0, 45)");
    await expect(codeInput(page)).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath("guide-code-empty.png") });

    await codeInput(page).fill("wrong-code");
    await enter(page).click();
    await expect(status(page)).toHaveText("맞지 않는 접속 코드예요. 책에 적힌 코드를 다시 확인해 주세요.");
    const [messageBox, submitBox] = await Promise.all([status(page).boundingBox(), enter(page).boundingBox()]);
    expect(messageBox.y).toBeGreaterThan(submitBox.y + submitBox.height);
    if (width > 600) expect((await purchase(page).boundingBox()).y).toBeCloseTo(submitBox.y, 0);
    await expect(codeInput(page)).toBeFocused();
    await expect(page).toHaveURL(/\/\?next=/);
    await page.screenshot({ path: testInfo.outputPath("guide-code-invalid.png") });

    await codeInput(page).fill(` ${accessCode.toUpperCase()} `);
    await expect(status(page)).toHaveText("");
    await codeInput(page).press("Enter");
    await expect(page).toHaveURL(/\/kanji\/%E6%9C%A8\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("木");
  });

  test("a device that entered the code opens PDF links directly, keeps filters and Starpath, and refuses off-site returns", async ({ page }) => {
    await prepare(page);
    await page.goto("/");
    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(page).toHaveURL(/\/kanji\/$/);
    await expect(page.getByRole("heading", { name: "한자 도감", exact: true })).toBeVisible();

    await page.goto("/kanji/%E6%9E%97/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("林");
    await page.goto("/kanji/?jlpt=JLPT%20N5");
    await expect(page).toHaveURL(/\/kanji\/\?jlpt=JLPT%20N5$/);
    await page.goto("/learn/game/");
    await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "門");
    await page.goto("/guide/?next=" + encodeURIComponent("/kanji/林/"));
    await expect(page).toHaveURL(/\/kanji\/%E6%9E%97\/$/);

    for (const next of ["//example.com/", "https://example.com/", "/\\example.com", "/about/"]) {
      await page.goto("/guide/?next=" + encodeURIComponent(next));
      await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/kanji\/$/);
    }
  });

  test("blocked local storage requires the code and can fall back to a valid cookie", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } }));
    await prepare(page, { consent: false });
    await page.goto("/kanji/%E6%9C%A8/");
    await expect(page).toHaveURL("/?next=%2Fkanji%2F%25E6%259C%25A8%2F");
    await expect(footerLinks(page)).toBeHidden();
    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(page).toHaveURL(/\/kanji\/%E6%9C%A8\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("木");
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("木");
  });

  test("storage and cookie exceptions do not grant admission or break the entry page", async ({ page }) => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      function blocked() { throw new DOMException("blocked", "SecurityError"); }
      Object.defineProperty(window, "localStorage", { get: blocked });
      Object.defineProperty(Document.prototype, "cookie", { get: blocked, set: blocked });
    });
    await prepare(page, { consent: false });
    await page.goto("/learn/game/");
    await expect(page).toHaveURL("/?next=%2Flearn%2Fgame%2F");
    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(status(page)).toContainText("입장 기록을 저장하지 못했어요");
    await expect(enter(page)).toBeEnabled();
    await expect(footerLinks(page)).toBeHidden();
    expect(errors).toEqual([]);
  });

  // Fills this origin's localStorage to its real quota: reads still work, every write throws QuotaExceededError.
  const fillStorage = page => page.evaluate(() => {
    let low = 0, high = 16 * 1024 * 1024;
    while (low + 1 < high) {
      const size = Math.floor((low + high) / 2);
      try { localStorage.setItem("fill", "x".repeat(size)); low = size; } catch { high = size; }
    }
    try { localStorage.setItem("probe", "1"); return "writable"; } catch (error) { return error.name; }
  });

  test("a browser whose localStorage is full keeps the code in a cookie and reaches the original kanji", async ({ page }) => {
    await prepare(page);
    await page.goto("/kanji/%E6%9C%A8/?from=pdf#reading");
    expect(await fillStorage(page)).toBe("QuotaExceededError");
    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(page).toHaveURL(/\/kanji\/%E6%9C%A8\/\?from=pdf#reading$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("木");
    await page.goto("/", { waitUntil: "commit" });
    await expect(page).toHaveURL(/\/kanji\/$/);
    await page.goto("/learn/game/");
    await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "門");
    await expect(footerLinks(page).getByRole("link")).toHaveText(footerLabels);
  });

  test("a browser that can keep the code nowhere is told so and stays on the guide", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Document.prototype, "cookie", { get: () => "", set: () => {}, configurable: true }));
    await prepare(page);
    await page.goto("/kanji/%E6%9C%A8/");
    expect(await fillStorage(page)).toBe("QuotaExceededError");
    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(status(page)).toHaveText("코드는 맞지만 이 브라우저에 입장 기록을 저장하지 못했어요. 브라우저 저장 공간을 비우거나 쿠키 차단을 풀고 다시 입장해 주세요.");
    await expect(page).toHaveURL(/\/\?next=%2Fkanji%2F%25E6%259C%25A8%2F$/);
    await expect(codeInput(page)).toHaveValue(accessCode);
    await expect(enter(page)).toBeEnabled();
  });

  for (const [width, height] of [[320, 568], [360, 740], [375, 667], [390, 844], [412, 915]]) test(`a first-time phone visitor from a PDF link reaches the code entry without scrolling at ${width}x${height}`, async ({ page }, testInfo) => {
    await prepare(page, { consent: false });
    await page.setViewportSize({ width, height });
    await page.goto("/kanji/%E6%9C%A8/");
    const banner = page.getByRole("region", { name: "방문 분석 선택" });
    await expect(banner).toBeVisible();
    await expect(banner.getByRole("link", { name: "자세히 보기" })).toHaveAttribute("href", "/privacy-policy/#clarity");
    const targets = [codeInput(page), enter(page), purchase(page)];
    const bannerTop = (await banner.boundingBox()).y;
    for (const target of targets) {
      const box = await target.boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual(Math.min(height, bannerTop));
    }
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await page.screenshot({ path: testInfo.outputPath(`guide-first-screen-${width}x${height}.png`) });
    await banner.getByRole("button", { name: "거부" }).click();
    const box = await purchase(page).boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  });
  test("the purchase countdown updates at midnight in Korea and ends after its last day", async ({ page }) => {
    await prepare(page);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.clock.install({ time: new Date("2026-12-11T23:59:00+09:00") });
    await page.goto("/");

    const countdown = page.locator(".guide-book-countdown");
    const listPrice = page.locator(".guide-book-list-price");
    await expect(countdown).toHaveText("D-30일");
    await expect(countdown).toHaveCSS("text-decoration-line", "none");
    const [countdownBox, priceBox] = await Promise.all([countdown.boundingBox(), listPrice.boundingBox()]);
    expect(countdownBox.x + countdownBox.width).toBeLessThan(priceBox.x);
    expect(countdownBox.y).toBeLessThan(priceBox.y + priceBox.height);
    expect(countdownBox.y + countdownBox.height).toBeGreaterThan(priceBox.y);

    await page.clock.fastForward(60_000);
    await expect(countdown).toHaveText("D-29일");
    await page.clock.setSystemTime(new Date("2027-01-10T23:59:00+09:00"));
    await page.reload();
    await expect(countdown).toHaveText("D-Day");
    await page.clock.fastForward(60_000);
    await expect(countdown).toBeHidden();
  });

  test("before entry the root and direct guide omit footer navigation", async ({ page }) => {
    await prepare(page);
    await page.goto("/");
    await expect(codeInput(page)).toBeVisible();
    await expect(purchaseLinks(page)).toHaveCount(2);
    await expect(footerLinks(page)).toBeHidden();
    await expect(page.locator("footer").getByRole("button", { name: "방문 분석 설정" })).toBeVisible();
    await page.goto("/guide/");
    await expect(footerLinks(page)).toBeHidden();
    await expect(page.locator(".guide-entry, .guide-buy-end")).toHaveCount(0);
    await expect(page.locator(".guide-sample-card")).toHaveCount(12);
    await expect(page.locator("#guide-examples a[href^='/kanji/']")).toHaveCount(0);
    await page.goto("/?guide=1#web-guide");
    await expect(page).toHaveURL("/guide/#web-guide");
    await expect(page.locator(".guide-entry, .guide-buy-end")).toHaveCount(0);
  });
});

test("every footer shows all navigation links after entry", async ({ page }) => {
  await prepare(page);
  for (const path of ["/guide/", ...openPaths, "/kanji/", "/kanji/木/", "/learn/", "/learn/game/", "/reading/"]) {
    await page.goto(path);
    await expect(footerLinks(page).getByRole("link"), path).toHaveText(footerLabels);
    await expect(footerLinks(page).getByRole("link", { name: "이용 가이드" }), path).toHaveAttribute("href", "/guide/");
  }
});

test("the guide uses the same side edges as the catalog and study pages", async ({ page }) => {
  await prepare(page);
  const sideEdges = async selector => {
    const panel = page.locator(selector);
    await expect(panel).toBeVisible();
    return panel.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      const brand = document.querySelector(".site-header .brand-link").getBoundingClientRect();
      const theme = document.querySelector(".site-header .theme-toggle").getBoundingClientRect();
      return { left: bounds.left, right: bounds.right, brand: brand.left, theme: theme.right };
    });
  };

  for (const width of [390, 1025, 1087, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/guide/");
    const guide = await sideEdges(".guide-main");
    expect(guide.brand).toBeCloseTo(guide.left, 0);
    expect(guide.theme).toBeCloseTo(guide.right, 0);
    await page.goto("/kanji/");
    expect(await sideEdges("main.material-page")).toEqual(guide);
    await page.goto("/learn/");
    expect(await sideEdges("#gameView")).toEqual(guide);
  }
});

test("the footer opens the learning guide without asking an admitted reader to enter or buy again", async ({ page }) => {
  await prepare(page);
  await page.goto("/about/");
  await page.locator("footer").getByRole("link", { name: "이용 가이드" }).click();
  await expect(page).toHaveURL("/guide/");
  await expect(page.locator(".guide-entry, .guide-buy-end")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "가이드 목차" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the guide switches all sample illustrations together and opens cards for admitted readers", async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/guide/#guide-examples");
  const examples = page.locator("#guide-examples");
  const toggle = examples.getByRole("switch", { name: "애니 그림 보기" });
  const cards = examples.locator(".guide-sample-card");
  const pictures = examples.locator(".guide-sample-art img");
  await expect(examples.getByRole("list", { name: "한자 그림 예시" }).getByRole("link")).toHaveCount(12);
  await expect(cards.locator(".guide-sample-glyph")).toHaveText([..."門問聞関閉開間閑人大足川"]);
  await expect(examples.locator("a[href='/kanji/']")).toHaveCount(0);
  await expect(pictures).toHaveCount(24);
  await expect(toggle).toHaveText("심플애니");
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  const visibleSources = () => pictures.evaluateAll(images => images
    .filter(img => Number(getComputedStyle(img).opacity) === 1)
    .map(img => new URL(img.src).pathname.split("/")[2]));
  expect(await visibleSources()).toEqual(Array(12).fill("image2"));
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  expect(await visibleSources()).toEqual(Array(12).fill("image1"));
  await cards.last().scrollIntoViewIfNeeded();
  await expect.poll(() => pictures.evaluateAll(images =>
    images.every(img => img.complete && img.naturalWidth > 0)
  )).toBe(true);
  await toggle.press("Space");
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  expect(await visibleSources()).toEqual(Array(12).fill("image2"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await cards.last().click();
  await expect(page).toHaveURL(/\/kanji\/%E5%B7%9D\/$/);
});
