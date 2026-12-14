import "./character-page.js";
import "./dictionary.css";

// Only the search preview offers purchase. The PDF's sample lookup stays read-only.
const lookup = document.querySelector(".study-lookup");
const offer = document.getElementById("offer");
const details = document.createElement("button");
details.type = "button";
details.className = "popover-go";
details.textContent = "자세히 보기 →";
details.setAttribute("aria-haspopup", "dialog");
lookup.querySelector(".study-lookup-close").before(details);

// Capture before the shared picture switch can request the alternate illustration.
document.addEventListener("click", event => {
  if (!event.target.closest("[data-offer], [data-art-other], .study-lookup .popover-go")) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (lookup.open) lookup.querySelector(".study-lookup-close").click();
  offer.showModal();
}, true);
