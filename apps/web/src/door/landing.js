// The door: one scene, one camera. The camera never really moves; it shows
// a piece of one fixed view, so a still, the empty niche and the live body can all be put
// on the same pixels with a 2D transform. This file decides which piece to show, how far
// the figure is turned and how lit the bone is. body.js (three.js) only draws the figure,
// and is loaded after the first still is on screen. Without it, the stills do the same job.
// Importing this file starts the door; stopLanding() ends it when the app takes the page.

const door = document.getElementById("door");
const stage = door.querySelector(".stage");
const main = door.querySelector("main");
// Every listener outside the door hangs on this, so stopLanding() takes them all away.
const gone = new AbortController();
const listening = { signal: gone.signal };
const scene = JSON.parse(document.getElementById("paraeus-scene").textContent);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const tall = matchMedia("(max-aspect-ratio: 4/5)");

const poster = stage.querySelector(".stage__poster");
const still = stage.querySelector(".stage__still");
const film = stage.querySelector(".stage__film");
const plate = stage.querySelector(".stage__plate");
const papers = stage.querySelector(".stage__papers");
const canvas = stage.querySelector(".stage__body");
const glowDot = stage.querySelector(".stage__glow");
const ring = stage.querySelector(".ring");
const handle = door.querySelector(".turn");
const moment = door.querySelector(".moment");
const pile = door.querySelector(".pile");
const covers = [...door.querySelectorAll(".panel, .yours, .unknown, .foot")];
const explain = door.querySelector(".explain");
const words = [...door.querySelectorAll(".word")];

// ---------- which piece of the scene ----------

/** A shot from shots.json as a box on the focus plane, in metres. */
function box(name) {
  const shot = scene.shots[name];
  const height = (shot.width * shot.px[1]) / shot.px[0];
  return { left: shot.x - shot.width / 2, right: shot.x + shot.width / 2, top: shot.y + height / 2, bottom: shot.y - height / 2 };
}

const SHOT = {
  wide: { poster: box("hero_l"), focus: 0.8 },
  tall: { poster: box("hero_p"), focus: 0.5 },
};
const PLATE = box("plate");
// The film of the sheets landing: where its frame lies on the focus plane, in metres.
// From tools/paraeus/out/papers/papers.json in the site's repository.
const PAPERS = { left: -1.8728, right: -0.4014, top: 2.0347, bottom: 0.6899 };

// Where the camera rests in the moment, per word: how much of the scene's height it shows
// and where L1 sits on the screen (fractions from the left and from the top).
// `h` is the height shown in metres, `y` where L1 sits from the top. The wide ones keep
// the crop from neck to hip.
const REST = {
  wide: {
    x: 0.72,
    none: { h: 0.62, y: 0.62 }, careful: { h: 0.56, y: 0.6 },
    l1: { h: 0.44, y: 0.54 }, body: { h: 0.26, y: 0.5 }, fracture: { h: 0.34, y: 0.5 },
  },
  tall: {
    x: 0.5,
    none: { h: 1.05, y: 0.3 }, careful: { h: 0.95, y: 0.3 },
    l1: { h: 0.7, y: 0.28 }, body: { h: 0.42, y: 0.25 }, fracture: { h: 0.52, y: 0.26 },
  },
};
// How lit things are, per word: the glow on the skin, L1 itself, the spine beside it.
const LIGHT = {
  none: { glow: 0, vertebra: 0, column: 0 },
  opening: { glow: 1, vertebra: 0.55, column: 0 },
  l1: { glow: 0.9, vertebra: 0.95, column: 0.6 },
  body: { glow: 1, vertebra: 1, column: 0.12 },
  fracture: { glow: 1, vertebra: 0.9, column: 0.28 },
  careful: { glow: 0, vertebra: 0, column: 0 },
  // After the pile: everything about the back in one place.
  back: { glow: 0.7, vertebra: 0.85, column: 1 },
};

let width = 1;
let height = 1;
let kind = "wide";

/** The opening: the still's own box, cut the way `object-fit: cover` cuts it. */
function openingView() {
  const { poster: p, focus } = SHOT[kind];
  const aspect = width / height;
  const pw = p.right - p.left;
  const ph = p.top - p.bottom;
  if (aspect > pw / ph) {
    const h = pw / aspect;
    return { cx: (p.left + p.right) / 2, cy: (p.top + p.bottom) / 2, h };
  }
  const w = ph * aspect;
  return { cx: p.left + focus * (pw - w) + w / 2, cy: (p.top + p.bottom) / 2, h: ph };
}

function restView(word) {
  const rest = REST[kind];
  const { h, y } = rest[word || "none"];
  const w = (h * width) / height;
  return { cx: scene.l1.x + (0.5 - rest.x) * w, cy: scene.l1.y + (y - 0.5) * h, h };
}

const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

function between(a, b, t) {
  return { cx: mix(a.cx, b.cx, t), cy: mix(a.cy, b.cy, t), h: Math.exp(mix(Math.log(a.h), Math.log(b.h), t)) };
}

function edges(view) {
  const w = (view.h * width) / height;
  return { left: view.cx - w / 2, right: view.cx + w / 2, top: view.cy + view.h / 2, bottom: view.cy - view.h / 2 };
}

// ---------- state ----------

let active = null;        // the pressed word, or null
let progress = 0;         // 0 at the opening, 1 in the moment
let toPile = 0;           // 0 in the moment, 1 at the pile of papers
let toBack = 0;           // 0 at the pile, 1 back at the one body
let view = null;          // what the camera shows now
let speed = { cx: 0, cy: 0, h: 0 };
let angle = 0;            // how far the figure is turned, radians
let spin = 0;             // its turning speed
let held = false;         // a hand is on it
let lastTouch = 0;
let light = { ...LIGHT.opening };
let ignite = null;        // { from, to, start } while a word's place is being lit
let body = null;          // the live figure, once it has taken over
let filmBox = null;       // where the film lies on the scene, while it plays in the figure's place
let frame = 0;
let last = 0;
let stopped = false;      // the app has taken the page

/** The pile of forty papers, left of the niche: where it sits on the screen and how much is shown. */
function pileView() {
  const at = kind === "tall" ? { h: 1.05, x: 0.5, y: 0.34 } : { h: 0.9, x: 0.66, y: 0.5 };
  const w = (at.h * width) / height;
  // Never past the left edge of the picture of the room, however wide the screen.
  const cx = Math.max(scene.pile.x + (0.5 - at.x) * w, PLATE.left + w / 2);
  return { cx, cy: scene.pile.y + (at.y - 0.5) * at.h, h: at.h };
}

function target() {
  const word = toPile > 0.5 ? null : active;
  const here = between(openingView(), restView(word), ease(progress));
  return between(between(here, pileView(), ease(toPile)), restView(null), ease(toBack));
}

function lightTarget() {
  const e = ease(progress);
  const word = active ? LIGHT[active] : { glow: mix(LIGHT.opening.glow, 0, e), vertebra: mix(LIGHT.opening.vertebra, 0, e), column: 0 };
  const away = ease(toPile);
  const back = ease(toBack);
  const out = {};
  for (const key of ["glow", "vertebra", "column"]) out[key] = mix(mix(word[key], 0, away), LIGHT.back[key], back);
  return out;
}

// ---------- drawing ----------

function put(element, at, shown) {
  const scale = width / (shown.right - shown.left);
  const s = ((at.right - at.left) * scale) / 1000;
  element.style.transform = `translate3d(${(at.left - shown.left) * scale}px, ${(shown.top - at.top) * scale}px, 0) scale(${s})`;
}

/** Where L1 is on screen when the figure has its back to us and nothing but stills are shown. */
function flatPlace(shown) {
  const reach = scene.distance / (scene.camera.z - scene.l1.z);
  const x = scene.camera.x + (scene.l1.x - scene.camera.x) * reach;
  const y = scene.camera.y + (scene.l1.y - scene.camera.y) * reach;
  return { x: ((x - shown.left) / (shown.right - shown.left)) * width, y: ((shown.top - y) / (shown.top - shown.bottom)) * height, facing: 1 };
}

function draw(spread) {
  const shown = edges(view);
  const posterBox = SHOT[kind].poster;
  put(poster, posterBox, shown);
  put(still, posterBox, shown);
  put(plate, PLATE, shown);
  let at;
  if (body) {
    if (papers) put(papers, PAPERS, shown);
    body.draw(shown, angle, { ...light, spread });
    at = body.place(body.anchors.anchor_L1, shown, angle);
  } else {
    // Stills only: the lit still at the opening, the unlit one in the moment, and the
    // light as a soft dot over it.
    const e = ease(progress);
    still.style.opacity = String(e);
    if (filmBox) put(film, filmBox, shown);
    at = flatPlace(shown);
    const metre = width / (shown.right - shown.left);
    const size = scene.glow.reach[0] * 2.3 * metre * mix(0.35, 1, spread);
    glowDot.style.transform = `translate3d(${at.x - 1}px, ${at.y - 1}px, 0) scale(${size}, ${size * (scene.glow.reach[1] / scene.glow.reach[0])})`;
    glowDot.style.opacity = String(clamp(light.glow * e, 0, 1));
  }
  ring.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`;
  const marked = active !== null && progress > 0.6 && toPile < 0.15 && at.facing > 0.25;
  ring.classList.toggle("is-on", marked);
  ring.classList.toggle("is-careful", active === "careful");
  stage.style.setProperty("--p", ease(progress).toFixed(3));
}

function step(now) {
  frame = 0;
  const dt = clamp((now - last) / 1000, 0.001, 0.05);
  last = now;
  let busy = false;

  // The camera follows its target like a hand: quickly at first, then settling.
  const goal = target();
  if (calm.matches) {
    view = goal;
  } else {
    const stiff = 46;
    const damp = 2 * Math.sqrt(stiff) * 0.92;
    for (const key of ["cx", "cy", "h"]) {
      const here = key === "h" ? Math.log(view.h) : view[key];
      const there = key === "h" ? Math.log(goal.h) : goal[key];
      speed[key] += (stiff * (there - here) - damp * speed[key]) * dt;
      const next = here + speed[key] * dt;
      view[key] = key === "h" ? Math.exp(next) : next;
      if (Math.abs(there - next) > 0.0004 || Math.abs(speed[key]) > 0.0008) busy = true;
    }
  }

  // The figure keeps turning a little after the hand lets go, then finds its way back.
  if (body && !held) {
    const idle = now - lastTouch;
    const home = active !== null || toPile > 0.05 || idle > 1400 ? 9 : 0;
    spin += (-home * angle - (home ? 5.2 : 1.6) * spin) * dt;
    angle += spin * dt;
    if (Math.abs(spin) > 0.002 || (home && Math.abs(angle) > 0.002)) busy = true;
    else if (!home && Math.abs(angle) > 0.002) busy = true;
    if (!busy && home) angle = 0;
  }

  // Light. A word's place is lit in 700 ms: it grows from inside, goes a little past, settles.
  const wanted = lightTarget();
  let spread = 1;
  if (ignite) {
    const t = clamp((now - ignite.start) / 700, 0, 1);
    const grow = 1 - Math.pow(1 - t, 3);
    const past = 1 + 0.28 * Math.sin(Math.PI * t) * (1 - t);
    for (const key of ["glow", "vertebra", "column"]) light[key] = mix(ignite.from[key], wanted[key], grow) * (key === "glow" ? past : 1);
    spread = calm.matches ? 1 : mix(0, 1, grow) * (1 + 0.1 * Math.sin(Math.PI * t) * (1 - t));
    if (t < 1) busy = true;
    else ignite = null;
  } else {
    for (const key of ["glow", "vertebra", "column"]) {
      const gap = wanted[key] - light[key];
      light[key] += gap * Math.min(1, dt * 7);
      if (Math.abs(gap) > 0.004) busy = true;
    }
  }

  draw(spread);
  if (handle) handle.setAttribute("aria-valuenow", String(Math.round(((angle * 180) / Math.PI) % 360)));
  if (busy) wake();
}

function wake() {
  if (!frame && !stopped) {
    if (!last || performance.now() - last > 200) last = performance.now() - 16;
    frame = requestAnimationFrame(step);
  }
}

function measure() {
  width = stage.clientWidth || innerWidth;
  height = stage.clientHeight || innerHeight;
  kind = tall.matches ? "tall" : "wide";
  if (body) body.resize(width, height, Math.min(devicePixelRatio || 1, quality));
  if (!view) view = target();
  wake();
}

function scrolled() {
  // The page scrolls as it always does, and the camera reads where it is: it sets off
  // for a section during the last screen before that section arrives.
  const screen = innerHeight;
  progress = clamp(1 - (moment.offsetTop - scrollY) / screen, 0, 1);
  toPile = clamp(1 - (pile.offsetTop - scrollY) / screen, 0, 1);
  // With the papers falling there is something to watch at the pile, so the camera stays longer.
  const stay = body && papers ? 1.15 : 0.35;
  toBack = clamp((scrollY - pile.offsetTop - screen * stay) / (screen * 0.9), 0, 1);
  pile.classList.toggle("is-one", toBack > 0.5);
  reading();
  falling();
  // The film is the opening's. Under the moment's still it rests.
  if (filmBox) {
    if (progress > 0.95) film.pause();
    else if (film.paused) film.play().catch(() => undefined);
  }
  // The hint for turning belongs to the figure: gone while a full picture covers it.
  const line = screen * 0.75;
  door.classList.toggle("is-covered", covers.some((part) => {
    const edge = part.getBoundingClientRect();
    return edge.top < line && edge.bottom > line;
  }));
  wake();
}

// ---------- the papers ----------

// The plate shows the pile as it ends: forty sheets. Over it lies a film of them landing,
// one after another. It waits on its first frame, the bare plinth, and runs when the
// camera has come to the pile. Scrolled back up above the pile, it is set for another run.
let dropped = false;

async function layPapers() {
  if (!papers) return;
  const first = new Image();
  first.src = papers.dataset.first;
  await waitFor(first);
  if (!first.naturalWidth) return;
  papers.poster = first.src;
  papers.classList.add("is-ready");
  wake();
}

function falling() {
  if (!papers || !body || !papers.classList.contains("is-ready")) return;
  if (!papers.getAttribute("src") && progress > 0.2) {
    papers.src = papers.dataset.src;
    papers.load();
  }
  if (toPile > 0.6 && !dropped) {
    dropped = true;
    papers.playbackRate = 1.3;
    // A browser that will not play it gets the plate's pile as it is.
    papers.play().catch(() => papers.classList.remove("is-ready"));
  } else if (toPile < 0.02 && dropped && papers.readyState > 0) {
    dropped = false;
    papers.pause();
    papers.currentTime = 0;
  }
}

// ---------- words ----------

function show(next) {
  if (next === active) return;
  const before = { ...light };
  active = next;
  for (const other of words) other.setAttribute("aria-pressed", String(other.dataset.word === active));
  for (const entry of explain.querySelectorAll("dl > div")) entry.classList.toggle("is-on", entry.dataset.word === active);
  explain.classList.toggle("has-word", active !== null);
  if (active && LIGHT[active].glow > 0) {
    // Going from one lit word to another, the light dips first so it can be lit again.
    ignite = { from: { glow: before.glow * 0.25, vertebra: before.vertebra * 0.4, column: before.column }, start: performance.now() };
  } else {
    ignite = null;
  }
  lastTouch = 0;
  wake();
}

function press(word) {
  show(active === word.dataset.word ? null : word.dataset.word);
}

// Scrolling through the moment opens the words in the order they are written, one stretch
// of the page each, so the explanations are met without a press. A press still chooses a
// word, and holds until the page has scrolled on into the next stretch.
let stretch = -1;

function reading() {
  const held = moment.offsetHeight - innerHeight;
  const at = held > 0 ? (scrollY - moment.offsetTop) / held : -1;
  const lead = 0.06;
  const now = at < lead ? -1 : Math.min(words.length - 1, Math.floor(((at - lead) / (1 - lead)) * words.length));
  if (now === stretch) return;
  stretch = now;
  show(now < 0 ? null : words[now].dataset.word);
}

for (const word of words) word.addEventListener("click", () => press(word));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && active) press(words.find((w) => w.dataset.word === active));
}, listening);

// ---------- turning the figure ----------

let quality = 2;

function turning() {
  let from = 0;
  let pointer = null;
  let lastX = 0;
  let lastTime = 0;
  main.classList.add("can-turn");
  main.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.target.closest("a, button, .explain, .line, .eyebrow, h1, p")) return;
    pointer = event.pointerId;
    from = event.clientX;
    lastX = event.clientX;
    lastTime = event.timeStamp;
    held = false;
  });
  addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointer) return;
    if (!held) {
      // A finger moving mostly down is scrolling, and is left alone.
      if (Math.abs(event.clientX - from) < 6) return;
      held = true;
      spin = 0;
      main.classList.add("is-turning");
    }
    const dx = event.clientX - lastX;
    const dt = Math.max(1, event.timeStamp - lastTime) / 1000;
    angle += (dx / width) * Math.PI * 1.15;
    spin = mix(spin, ((dx / width) * Math.PI * 1.15) / dt, 0.5);
    lastX = event.clientX;
    lastTime = event.timeStamp;
    wake();
  }, listening);
  const release = (event) => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (!held) return;
    held = false;
    spin = clamp(spin, -9, 9);
    lastTouch = performance.now();
    main.classList.remove("is-turning");
    wake();
    setTimeout(wake, 1450);
  };
  addEventListener("pointerup", release, listening);
  addEventListener("pointercancel", release, listening);

  handle.hidden = false;
  requestAnimationFrame(() => handle.classList.add("is-on"));
  handle.addEventListener("keydown", (event) => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === "Home") {
      angle = 0;
      spin = 0;
    } else if (way) {
      spin += way * 2.4;
      lastTouch = performance.now();
      setTimeout(wake, 1450);
    } else {
      return;
    }
    event.preventDefault();
    wake();
  });
}

// ---------- taking over from the still ----------

function canDraw() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch {
    return false;
  }
}

function waitFor(image) {
  return image.decode ? image.decode().catch(() => undefined) : Promise.resolve();
}

/** The film's frame on the scene: the opening's wide crop, or the tall piece cut out of it. */
function filmPlace() {
  const wide = box("hero_l");
  if (kind === "wide") return wide;
  const across = wide.right - wide.left;
  return { ...wide, left: wide.left + 0.54125 * across, right: wide.left + (0.54125 + 0.3675) * across };
}

/** Where the figure cannot be drawn live, rendered frames turn it and light L1 at the opening. */
function startFilm() {
  if (!film || calm.matches || navigator.connection?.saveData) return;
  const place = filmPlace();
  film.addEventListener("playing", () => {
    filmBox = place;
    stage.classList.add("has-film");
    wake();
  }, { once: true });
  film.src = film.dataset[kind];
  film.play().catch(() => undefined);
}

async function stillsOnly() {
  // No live body: the unlit still joins the lit one, and the camera pans over both.
  still.src = still.dataset[kind];
  await waitFor(still);
  wake();
  startFilm();
}

async function goLive() {
  if (calm.matches || navigator.connection?.saveData || !canDraw() || typeof DecompressionStream === "undefined") return stillsOnly();
  try {
    const assets = stage.dataset;
    plate.src = plate.dataset.src;
    const [{ start }] = await Promise.all([import("./body.js"), waitFor(plate)]);
    const live = await start({ canvas, scene, body: assets.body, shade: assets.shade, key: assets.key, veins: assets.veins });
    live.resize(width, height, Math.min(devicePixelRatio || 1, quality));
    live.draw(edges(view), angle, { ...light, spread: 1 });
    live.lost(() => {
      body = null;
      stage.classList.remove("is-live");
      door.classList.remove("is-live");
      stillsOnly();
    });
    body = live;
    layPapers();
    stage.classList.add("is-live");
    door.classList.add("is-live");
    turning();
    wake();
    watchSpeed();
  } catch (error) {
    console.warn("Paraeus: the live body did not start, the stills stay.", error);
    body = null;
    stillsOnly();
  }
}

/** If the first second of frames is slow, draw fewer pixels. Still slow: hand back to the stills. */
function watchSpeed() {
  let count = 0;
  let slow = 0;
  let before = performance.now();
  const tick = (now) => {
    if (now - before > 34) slow += 1;
    before = now;
    count += 1;
    wake();
    if (count < 45) return requestAnimationFrame(tick);
    if (slow > 18 && quality > 1) {
      quality = 1;
      measure();
    } else if (slow > 30) {
      body = null;
      stage.classList.remove("is-live");
      door.classList.remove("is-live");
      stillsOnly();
    }
    return undefined;
  };
  requestAnimationFrame(tick);
}

// ---------- start ----------

door.classList.add("is-js");
measure();
view = target();
scrolled();
// The camera takes the pictures over where CSS had put them: same box, so nothing jumps.
waitFor(poster).then(() => {
  stage.classList.add("is-driven");
  draw(1);
});
addEventListener("resize", () => {
  view = null;
  measure();
}, listening);
tall.addEventListener("change", () => {
  view = null;
  measure();
  if (!body && still.src) still.src = still.dataset[kind];
  if (filmBox) {
    filmBox = null;
    stage.classList.remove("has-film");
    startFilm();
  }
}, listening);
addEventListener("scroll", scrolled, { passive: true, signal: gone.signal });

const begin = () => (window.requestIdleCallback ? requestIdleCallback(goLive, { timeout: 1500 }) : setTimeout(goLive, 300));
if (document.readyState === "complete") begin();
else addEventListener("load", begin, { once: true, signal: gone.signal });

/** Ends the door's scene: its listeners, its frames, its film and the live body's graphics memory. */
export function stopLanding() {
  gone.abort();
  stopped = true;
  if (frame) cancelAnimationFrame(frame);
  film.pause();
  if (papers) papers.pause();
  if (body) body.dispose();
  body = null;
}
