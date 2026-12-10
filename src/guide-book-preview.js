export function setupBookPreview(preview) {
  if (!preview) return;

  const track = preview.querySelector("[data-book-pages]");
  const pages = Array.from(track.children);
  const progress = preview.querySelector("[data-book-progress]");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let currentPage = Math.max(0, pages.findIndex(page => page.hasAttribute("data-current")));
  let inView = false;
  let hovered = false;
  let manualUntil = 0;
  let activePointer;
  let mouseDrag;
  let timer;
  let scrollFrame;

  function scrollToPage(index, behavior) {
    track.scrollTo({
      left: pages[index].offsetLeft - pages[0].offsetLeft,
      behavior,
    });
  }

  function advance(direction) {
    const destination = (currentPage + direction + pages.length) % pages.length;
    const wraps = Math.abs(destination - currentPage) > 1;
    scrollToPage(destination, wraps || reducedMotion.matches ? "auto" : "smooth");
  }

  function updateProgress() {
    progress.style.setProperty("--guide-book-page-index", String(currentPage));
    progress.setAttribute("aria-valuenow", String(currentPage + 1));
    progress.setAttribute("aria-valuetext", `PDF ${pages[currentPage].dataset.bookPage}쪽`);
  }

  function nearestPage() {
    const stride = pages[1].offsetLeft - pages[0].offsetLeft;
    return stride ? Math.max(0, Math.min(pages.length - 1, Math.round(track.scrollLeft / stride))) : currentPage;
  }

  function updateCurrentPage() {
    scrollFrame = undefined;
    const nearest = nearestPage();
    if (nearest === currentPage) return;
    pages[currentPage].removeAttribute("data-current");
    pages[nearest].setAttribute("data-current", "");
    currentPage = nearest;
    updateProgress();
  }

  function updateTimer() {
    clearInterval(timer);
    if (inView && !document.hidden && !reducedMotion.matches) {
      timer = setInterval(() => {
        if (!hovered && activePointer === undefined && !track.matches(":focus-within") && performance.now() >= manualUntil) {
          advance(1);
        }
      }, 1500);
    }
  }

  function pauseForReading() {
    manualUntil = performance.now() + 2200;
  }

  function endPointerInteraction(event) {
    if (event.pointerId !== activePointer) return;
    activePointer = undefined;
    pauseForReading();

    if (track.hasAttribute("data-dragging")) {
      const destination = nearestPage();
      track.removeAttribute("data-dragging");
      scrollToPage(destination, reducedMotion.matches ? "auto" : "smooth");
    } else if (mouseDrag && event.type === "pointerup" && track.contains(event.target)) {
      track.focus({ preventScroll: true });
    }
    mouseDrag = undefined;
  }

  function movePointer(event) {
    if (event.pointerId !== activePointer || !mouseDrag) return;
    if (!(event.buttons & 1)) {
      endPointerInteraction(event);
      return;
    }

    const distance = mouseDrag.x - event.clientX;
    if (mouseDrag.startLeft === undefined) {
      if (Math.abs(distance) < 5) return;
      mouseDrag.startLeft = track.scrollLeft;
      track.setPointerCapture(event.pointerId);
      track.setAttribute("data-dragging", "");
    }
    track.scrollLeft = mouseDrag.startLeft + distance;
  }

  track.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    pauseForReading();
    advance(event.key === "ArrowRight" ? 1 : -1);
  });
  track.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    activePointer = event.pointerId;
    pauseForReading();

    if (event.pointerType !== "mouse") return;
    mouseDrag = { x: event.clientX };
    event.preventDefault();
  });
  window.addEventListener("pointermove", movePointer, { passive: true });
  window.addEventListener("pointerup", endPointerInteraction);
  window.addEventListener("pointercancel", endPointerInteraction);
  track.addEventListener("lostpointercapture", endPointerInteraction);
  track.addEventListener("focusout", pauseForReading);
  track.addEventListener("wheel", event => {
    if (event.deltaX || event.shiftKey) pauseForReading();
  }, { passive: true });
  track.addEventListener("pointerenter", event => {
    hovered = event.pointerType === "mouse";
  });
  track.addEventListener("pointerleave", () => {
    hovered = false;
  });
  track.addEventListener("scroll", () => {
    if (performance.now() < manualUntil) pauseForReading();
    if (scrollFrame === undefined) scrollFrame = requestAnimationFrame(updateCurrentPage);
  }, { passive: true });
  document.addEventListener("visibilitychange", updateTimer);
  reducedMotion.addEventListener("change", updateTimer);

  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= 0.25;
    updateTimer();
  }, { threshold: 0.25 });
  progress.style.setProperty("--guide-book-page-count", String(pages.length));
  progress.setAttribute("aria-valuemax", String(pages.length));
  updateProgress();
  progress.hidden = false;
  scrollToPage(currentPage, "auto");
  observer.observe(track);
  preview.setAttribute("data-ready", "");
}
