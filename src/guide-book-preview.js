export function setupBookPreview(preview) {
  if (!preview) return;

  const track = preview.querySelector("[data-book-pages]");
  const pages = Array.from(track.children);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let currentPage = 0;
  let inView = false;
  let hovered = false;
  let manualUntil = 0;
  let activePointer;
  let timer;
  let scrollFrame;

  function advance(direction) {
    const destination = (currentPage + direction + pages.length) % pages.length;
    const wraps = Math.abs(destination - currentPage) > 1;
    track.scrollTo({
      left: pages[destination].offsetLeft - pages[0].offsetLeft,
      behavior: wraps || reducedMotion.matches ? "auto" : "smooth",
    });
  }

  function updateCurrentPage() {
    scrollFrame = undefined;
    const stride = pages[1].offsetLeft - pages[0].offsetLeft;
    if (!stride) return;
    const nearest = Math.max(0, Math.min(pages.length - 1, Math.round(track.scrollLeft / stride)));
    if (nearest === currentPage) return;
    pages[currentPage].removeAttribute("data-current");
    pages[nearest].setAttribute("data-current", "");
    currentPage = nearest;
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
  }

  track.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    pauseForReading();
    advance(event.key === "ArrowRight" ? 1 : -1);
  });
  track.addEventListener("pointerdown", event => {
    activePointer = event.pointerId;
    pauseForReading();
  });
  window.addEventListener("pointerup", endPointerInteraction);
  window.addEventListener("pointercancel", endPointerInteraction);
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
  observer.observe(track);
  preview.setAttribute("data-ready", "");
  updateCurrentPage();
}
