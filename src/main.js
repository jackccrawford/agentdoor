import "./style.css";
import { createWorld } from "./world.js";
import { createAudio } from "./audio.js";
import { newRun, advance, STEP } from "./physics.js";
import { routeCenter, routeHalfWidth, clamp } from "./course.js";

const $ = (id) => document.getElementById(id),
  audio = createAudio();
const settings = {
  quality: "auto",
  motion: !matchMedia("(prefers-reduced-motion: reduce)").matches,
};
let best = { distance: 0, topSpeed: 0 };
try {
  const data = JSON.parse(localStorage.getItem("firnline.best.v1"));
  if (
    Number.isFinite(data?.distance) &&
    data.distance >= 0 &&
    data.distance < 1e8 &&
    Number.isFinite(data.topSpeed)
  )
    best = data;
} catch {}
const showBest = () => {
  $("intro-best").textContent = best.distance
    ? `Your longest line: ${best.distance.toLocaleString()} m`
    : "";
};
showBest();
let mode = "intro",
  run = newRun(),
  keys = new Set(),
  pointer = null,
  touchSteer = 0,
  touchBrake = false,
  accumulator = 0,
  last = performance.now(),
  fps = 60,
  fpsAge = 0,
  frames = 0,
  autoAge = 0;
let world;
const clearInput = () => {
  keys.clear();
  pointer = null;
  touchSteer = 0;
  touchBrake = false;
};
const setHidden = (id, value) => {
  $(id).hidden = value;
  $(id).inert = value;
};
function playingUI(value) {
  document.body.classList.toggle("playing", value);
  setHidden("hud", !value);
  setHidden("pause-button", !value);
  setHidden("touch-controls", !value);
  setHidden("hint", !value);
}
function start() {
  clearInput();
  run = newRun();
  mode = "running";
  accumulator = 0;
  world.reset();
  world.draw(run, mode, 1 / 60, settings.motion);
  setHidden("intro", true);
  setHidden("results", true);
  setHidden("paused", true);
  playingUI(true);
  $("hint").style.opacity = "1";
  world.canvas.focus({ preventScroll: true });
  last = performance.now();
}
function pause() {
  if (mode !== "running") return;
  mode = "paused";
  clearInput();
  accumulator = 0;
  setHidden("paused", false);
  $("resume").focus();
  audio.update(run, false);
}
function resume() {
  if (mode !== "paused") return;
  mode = "running";
  clearInput();
  setHidden("paused", true);
  world.canvas.focus({ preventScroll: true });
  last = performance.now();
}
function home() {
  mode = "intro";
  clearInput();
  run = newRun();
  world.reset();
  playingUI(false);
  setHidden("results", true);
  setHidden("paused", true);
  setHidden("intro", false);
  showBest();
  $("start").focus();
}
function fall() {
  mode = "fallen";
  clearInput();
  playingUI(false);
  setHidden("results", false);
  $("result-reason").textContent = run.reason;
  const distance = Math.floor(run.distance);
  $("final-distance").textContent = distance.toLocaleString();
  $("final-detail").textContent =
    `${Math.round(run.topSpeed * 3.6)} km/h top speed`;
  const record = distance > best.distance;
  $("new-best").textContent = record
    ? "Your longest line yet."
    : best.distance
      ? `Best line: ${best.distance.toLocaleString()} m`
      : "";
  if (record) {
    best = { distance, topSpeed: Math.round(run.topSpeed * 3.6) };
    try {
      localStorage.setItem("firnline.best.v1", JSON.stringify(best));
    } catch {}
  }
  $("retry").focus();
}
$("start").addEventListener("click", start);
$("retry").addEventListener("click", start);
$("restart").addEventListener("click", start);
$("resume").addEventListener("click", resume);
$("back").addEventListener("click", home);
$("pause-button").addEventListener("click", pause);
$("sound").addEventListener("click", () => {
  const enabled = audio.toggle();
  $("sound").textContent = enabled ? "Sound on" : "Sound off";
  $("sound").setAttribute("aria-pressed", String(enabled));
});
$("controls-button").addEventListener("click", () => {
  $("panel-content").innerHTML =
    '<h2>Find your line.</h2><dl class="keys"><dt>← → or A D</dt><dd>Carve left and right</dd><dt>↓ or Space</dt><dd>Set your edges to brake</dd><dt>↑ or W</dt><dd>Tuck for more speed</dd><dt>P or Escape</dt><dd>Pause your run</dd></dl><p>Release a turn to point downhill. Trees and rocks end the run. Your distance is your score.</p><p class="small">On a touchscreen, hold the steering buttons. With a mouse, hold and move across the slope.</p>';
  $("panel").showModal();
});
$("settings-button").addEventListener("click", () => {
  $("panel-content").innerHTML =
    `<h2>Make it yours.</h2><label>Graphics<select id="quality"><option value="auto">Balanced</option><option value="high">Sharper</option><option value="low">Smoother</option></select></label><label>Camera movement<input id="motion" type="checkbox"></label><p id="performance" class="small">${fps} frames per second</p><p class="small">Original terrain and skiing. Surface scans and firs from <a href="https://polyhaven.com/license" target="_blank" rel="noopener">Poly Haven (CC0)</a>. Barlow typefaces by Jeremy Tribby (OFL).</p>`;
  $("quality").value = settings.quality;
  $("motion").checked = settings.motion;
  $("quality").addEventListener("change", (e) => {
    settings.quality = e.target.value;
    world.quality(settings.quality);
    autoAge = 0;
  });
  $("motion").addEventListener(
    "change",
    (e) => (settings.motion = e.target.checked),
  );
  $("panel").showModal();
});
window.addEventListener("keydown", (e) => {
  if ($("panel").open) return;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key))
    e.preventDefault();
  if (e.key === "p" || e.key === "P" || e.key === "Escape") {
    e.preventDefault();
    if (!e.repeat) {
      if (mode === "running") pause();
      else if (mode === "paused") resume();
    }
    return;
  }
  if (e.key === "Enter" && e.target === world?.canvas) {
    if (mode === "intro" || mode === "fallen") start();
    return;
  }
  if (mode === "running") keys.add(e.key.toLowerCase());
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => {
  clearInput();
  pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    clearInput();
    pause();
  }
});
for (const [id, steer] of [
  ["left", -1],
  ["right", 1],
  ["brake", 0],
]) {
  $(id).addEventListener("pointerdown", (e) => {
    if (mode !== "running") return;
    e.preventDefault();
    $(id).setPointerCapture(e.pointerId);
    if (id === "brake") touchBrake = true;
    else touchSteer = steer;
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    $(id).addEventListener(event, () => {
      if (id === "brake") touchBrake = false;
      else if (touchSteer === steer) touchSteer = 0;
    });
}
function frame(now) {
  requestAnimationFrame(frame);
  const wallElapsed = (now - last) / 1000,
    elapsed = Math.min(0.1, wallElapsed);
  last = now;
  if (mode === "running") {
    let steer =
      (keys.has("arrowright") || keys.has("d") ? 1 : 0) -
      (keys.has("arrowleft") || keys.has("a") ? 1 : 0);
    if (pointer !== null)
      steer = clamp((pointer - innerWidth / 2) / (innerWidth * 0.32), -1, 1);
    if (touchSteer) steer = touchSteer;
    const input = {
      steer,
      brake:
        touchBrake || keys.has("arrowdown") || keys.has("s") || keys.has(" "),
      tuck: keys.has("arrowup") || keys.has("w"),
    };
    const obstacles = world.obstacles();
    accumulator += elapsed;
    while (accumulator >= STEP && run.state === "running") {
      advance(run, input, STEP, obstacles);
      accumulator -= STEP;
    }
    $("distance").textContent = Math.floor(run.distance).toLocaleString();
    $("speed").textContent = Math.round(run.speed * 3.6);
    $("edge-indicator").style.transform = `translateX(${run.edge * 60}px)`;
    $("surface").textContent = input.brake
      ? "Braking"
      : Math.abs(run.x - routeCenter(run.distance)) >
          routeHalfWidth(run.distance) + 2
        ? "Deep snow"
        : Math.abs(run.edge) > 0.3
          ? "On your edges"
          : input.tuck
            ? "Tucked in"
            : "Fresh snow";
    if (run.elapsed > 9) $("hint").style.opacity = "0";
    if (run.state === "fallen") fall();
  }
  world.draw(run, mode, elapsed, settings.motion, now / 1000);
  audio.update(run, mode === "running");
  frames++;
  fpsAge += wallElapsed;
  if (fpsAge >= 1) {
    fps = Math.round(frames / fpsAge);
    frames = fpsAge = 0;
    if ($("performance"))
      $("performance").textContent = `${fps} frames per second`;
    if (settings.quality === "auto") {
      autoAge = fps < 32 ? autoAge + 1 : Math.max(0, autoAge - 1);
      if (autoAge === 4) world.quality("low");
    }
  }
}
try {
  world = await createWorld($("world"), (n, total) => {
    $("load-status").textContent =
      n < total
        ? `Loading mountain surfaces ${n} / ${total}`
        : "Shaping the descent";
  });
  world.canvas.addEventListener("pointerdown", (e) => {
    if (mode !== "running") return;
    world.canvas.setPointerCapture(e.pointerId);
    pointer = e.clientX;
  });
  world.canvas.addEventListener("pointermove", (e) => {
    if (pointer !== null) pointer = e.clientX;
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    world.canvas.addEventListener(event, () => (pointer = null));
  $("start").disabled = false;
  $("start").innerHTML =
    'Begin descent<span class="arrow" aria-hidden="true">↘</span>';
  $("load-status").textContent = "Arrow keys to carve. Down to brake.";
  last = performance.now();
  requestAnimationFrame(frame);
} catch (error) {
  console.error(error);
  $("load-status").textContent =
    "The mountain could not load. Reload to try again, or use a browser with WebGL 2 enabled.";
  $("start").textContent = "Reload";
  $("start").disabled = false;
  $("start").replaceWith($("start").cloneNode(true));
  $("start").addEventListener("click", () => location.reload());
}
