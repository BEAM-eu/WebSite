/* ---------- Where each figure sits on screen ----------
   x, y = centre (0 to 1 across the screen)
   w / h = size as a share of screen width / height (the smaller one wins; "cover" fills the width) */
const LAYOUT = {
  wide: {
    mountain: { x: 0.5,  y: 0.44, cover: 1.08 },
    brain:    { x: 0.76, y: 0.53, w: 0.42, h: 0.82 },
    figure:   { x: 0.19, y: 0.53, w: 0.40, h: 0.86 },
    ridge:    { x: 0.5,  y: 0.46, cover: 1.08 },
    neuron:   { x: 0.20, y: 0.56, w: 0.42, h: 0.95 },
  },
  narrow: {
    mountain: { x: 0.45, y: 0.42, cover: 2.1 },
    brain:    { x: 0.5,  y: 0.38, w: 0.95, h: 0.52 },
    figure:   { x: 0.5,  y: 0.45, w: 1.05, h: 0.6 },
    ridge:    { x: 0.5,  y: 0.42, cover: 1.9 },
    neuron:   { x: 0.5,  y: 0.5,  w: 0.95, h: 0.75 },
  },
};

const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
const narrow = window.matchMedia("(max-width: 800px)");
const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);

/* ---------- Dots ---------- */
const canvas = document.getElementById("dots");
const ctx = canvas.getContext("2d");
const stops = [...document.querySelectorAll("[data-figure]")];

// points.js holds x, y and brightness for 14,000 dots per figure
const figures = {};
for (const [name, figure] of Object.entries(window.BEAM_POINTS)) {
  const bytes = Uint8Array.from(atob(figure.data), (c) => c.charCodeAt(0));
  figures[name] = { aspect: figure.aspect, dots: new Int16Array(bytes.buffer) };
}
const COUNT = 14000;
const noise = Float32Array.from({ length: COUNT }, (_, i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1);

let width = 0, height = 0, density = 1;
let position = 0;        // 0 = first figure, 1 = second, 1.5 = halfway to the third...
let lens = { x: 0, y: 0, tx: 0, ty: 0, followed: false };

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  lens.followed = false;
  lens.tx = lens.x = width * (narrow.matches ? 0.66 : 0.74);
  lens.ty = lens.y = height * (narrow.matches ? 0.3 : 0.34);
}

function place(name) {
  const spot = LAYOUT[narrow.matches ? "narrow" : "wide"][name];
  const { aspect, dots } = figures[name];
  const size = spot.cover
    ? Math.max((width * spot.cover) / aspect, height * 0.8)
    : Math.min((width * spot.w) / aspect, height * spot.h);
  return { dots, scale: size / 20000, x: width * spot.x, y: height * spot.y };
}

// how far the page has scrolled through the figures
function readPosition() {
  let p = 0;
  for (let i = 1; i < stops.length; i++) {
    const top = stops[i].getBoundingClientRect().top / height;
    // on phones panels cover the figure, so it forms before the panel arrives
    p += clamp(narrow.matches ? (1.38 - top) / 0.45 : (1.1 - top) / 0.75);
  }
  return p;
}

function drawDots(time) {
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const index = Math.min(stops.length - 1, Math.floor(position));
  const next = Math.min(stops.length - 1, index + 1);
  const t = position - index;
  const a = place(stops[index].dataset.figure);
  const b = place(stops[next].dataset.figure);

  const step = narrow.matches ? 2 : 1;
  const dot = narrow.matches ? 1.4 : 1.75;
  const drift = calm.matches ? 0 : 1.6;
  const layers = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];

  for (let i = 0; i < COUNT; i += step) {
    const k = i * 3;
    const n = noise[i];
    // each dot leaves at its own moment
    const m = t === 0 ? 0 : smooth(clamp(t * 1.6 - n * 0.6));
    let x = a.x + a.dots[k] * a.scale;
    let y = a.y + a.dots[k + 1] * a.scale;
    let light = a.dots[k + 2];
    if (m > 0) {
      x += (b.x + b.dots[k] * b.scale - x) * m;
      y += (b.y + b.dots[k + 1] * b.scale - y) * m;
      light += (b.dots[k + 2] - light) * m;
      const swirl = Math.sin(m * Math.PI) * 60 * (n - 0.5);
      x += swirl;
      y -= swirl * 0.8;
    }
    y += Math.sin(time * 0.0009 + x * 0.008 + n) * drift;
    if (x < -2 || y < -2 || x > width + 2 || y > height + 2) continue;
    layers[Math.min(3, light >> 6)].rect(x, y, dot, dot);
  }
  layers.forEach((path, i) => {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.4 + i * 0.2})`;
    ctx.fill(path);
  });
}

/* ---------- Lens: follows the pointer, then opens over Ai x Bioweek ---------- */
const lensLayer = document.querySelector(".lens");
const bioweek = document.getElementById("bioweek");

window.addEventListener("pointermove", (event) => {
  if (event.pointerType === "touch") return;
  lens.followed = true;
  lens.tx = event.clientX;
  lens.ty = event.clientY;
});

function lensOpening() {
  return smooth(clamp((1.55 - bioweek.getBoundingClientRect().top / height) / 0.85));
}

function drawLens(opening) {
  const ease = calm.matches ? 1 : 0.18;
  lens.x += (lens.tx - lens.x) * ease;
  lens.y += (lens.ty - lens.y) * ease;
  const base = Math.min(height * 0.2, width * 0.27);
  // without a mouse, the lens closes after the first screen; with one, it just gets smaller
  const rest = base * (1 - Math.min(1, position) * (lens.followed ? 0.4 : 1));
  const radius = rest + (Math.hypot(width, height) - rest) * opening;
  lensLayer.style.clipPath = `circle(${radius.toFixed(1)}px at ${lens.x.toFixed(1)}px ${lens.y.toFixed(1)}px)`;
}

/* ---------- One loop for both ---------- */
function frame(time) {
  const target = readPosition();
  position = calm.matches ? Math.round(target) : position + (target - position) * 0.14;
  if (Math.abs(target - position) < 0.0005) position = target;

  const opening = lensOpening();
  drawLens(opening);
  if (opening < 1) drawDots(time);   // nothing to draw once the tissue covers the screen
  requestAnimationFrame(frame);
}

resize();
position = readPosition();
window.addEventListener("resize", resize);
requestAnimationFrame(frame);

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
