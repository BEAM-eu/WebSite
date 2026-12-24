/* ---------- Hero title: scale BEAM to fill its panel, whatever the font ---------- */
const title = document.querySelector(".hero-title");
const word = title.querySelector("span");

function fitTitle() {
  title.style.fontSize = "100px";
  const size = (title.clientWidth / word.getBoundingClientRect().width) * 100;
  // never let the word take more than about a third of the screen height
  title.style.fontSize = Math.min(size, window.innerHeight * 0.36) + "px";
}

fitTitle();
document.fonts.ready.then(fitTitle);
document.fonts.addEventListener("loadingdone", fitTitle);
window.addEventListener("resize", fitTitle);

/* ---------- Lens: follows the pointer (or a finger) across the hero ---------- */
const hero = document.querySelector(".hero");
const lens = document.querySelector(".lens");

function moveLens(event) {
  const box = hero.getBoundingClientRect();
  lens.style.setProperty("--x", event.clientX - box.left + "px");
  lens.style.setProperty("--y", event.clientY - box.top + "px");
}

hero.addEventListener("pointermove", moveLens);
hero.addEventListener("pointerdown", moveLens);
// back to its resting place (set in styles.css) when the window changes size
window.addEventListener("resize", () => lens.removeAttribute("style"));

/* ---------- Menu on small screens ---------- */
const toggle = document.querySelector(".bar-toggle");
const menu = document.querySelector(".bar-menu");

function setMenu(open) {
  menu.classList.toggle("is-open", open);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.textContent = open ? "Close" : "Menu";
}

toggle.addEventListener("click", () => setMenu(!menu.classList.contains("is-open")));
menu.addEventListener("click", (event) => {
  if (event.target.closest("a")) setMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.classList.contains("is-open")) {
    setMenu(false);
    toggle.focus();
  }
});
