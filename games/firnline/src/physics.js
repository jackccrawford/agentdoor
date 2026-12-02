import { clamp, gradientAt, routeCenter, routeHalfWidth } from "./course.js";
export const STEP = 1 / 120;
export function newRun() {
  return {
    distance: 0,
    x: 0,
    speed: 2,
    heading: 0,
    edge: 0,
    elapsed: 0,
    topSpeed: 2,
    state: "running",
    reason: "",
  };
}
export function advance(run, input, dt, obstacles = []) {
  if (run.state !== "running" || dt <= 0) return;
  const steer = clamp(input.steer || 0, -1, 1),
    prevX = run.x,
    prevD = run.distance;
  run.edge += (steer - run.edge) * (1 - Math.exp(-5 * dt));
  const aim = run.edge * 1.05;
  run.heading += (aim - run.heading) * (1 - Math.exp(-5.5 * dt));
  const gradient = gradientAt(run.x, run.distance);
  const gravity =
    (9.81 *
      (-gradient.d * Math.cos(run.heading) -
        gradient.x * Math.sin(run.heading))) /
    Math.sqrt(1 + gradient.x ** 2 + gradient.d ** 2);
  const offPiste = clamp(
    (Math.abs(run.x - routeCenter(run.distance)) -
      routeHalfWidth(run.distance)) /
      40,
    0,
    1,
  );
  const air = input.tuck ? 0.0032 : 0.0064;
  const resistance =
    0.3 +
    offPiste * run.speed * 0.12 +
    run.speed ** 2 * air +
    Math.abs(run.edge) * run.speed * 0.22 +
    (input.brake ? 5.8 + run.speed * 0.25 : 0);
  run.speed = clamp(run.speed + (gravity - resistance) * dt, 0, 42);
  run.x += Math.sin(run.heading) * run.speed * dt;
  run.distance += Math.cos(run.heading) * run.speed * dt;
  run.elapsed += dt;
  run.topSpeed = Math.max(run.topSpeed, run.speed);
  for (const o of obstacles) {
    if (o.d < prevD - 5 || o.d > run.distance + 5) continue;
    const dx = run.x - prevX,
      dd = run.distance - prevD,
      l = dx * dx + dd * dd;
    const t = l
      ? clamp(((o.x - prevX) * dx + (o.d - prevD) * dd) / l, 0, 1)
      : 0;
    if (
      Math.hypot(o.x - prevX - t * dx, o.d - prevD - t * dd) <
      o.radius + 0.3
    ) {
      run.state = "fallen";
      run.reason =
        o.type === "rock"
          ? "Caught an edge on rock."
          : "The trees closed the line.";
      break;
    }
  }
  if (Math.abs(run.x - routeCenter(run.distance)) > 185) {
    run.state = "fallen";
    run.reason = "The line ended in deep snow.";
  }
}
