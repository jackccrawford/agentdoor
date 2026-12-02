import { test } from "node:test";
import assert from "node:assert/strict";
import {
  heightAt,
  gradientAt,
  obstaclesFor,
  routeCenter,
  routeHalfWidth,
  CHUNK,
} from "../src/course.js";
import { newRun, advance, STEP } from "../src/physics.js";
const travel = (run, seconds, input = {}) => {
  for (let i = 0; i < seconds / STEP; i++) advance(run, input, STEP);
  return run;
};
test("one continuous course is deterministic and connects across recycled sections", () => {
  assert.deepEqual(obstaclesFor(4), obstaclesFor(4));
  for (let d = 0; d < 12000; d += CHUNK) {
    const x = routeCenter(d),
      g = gradientAt(x, d);
    assert.ok(Number.isFinite(g.x) && g.d < 0);
    assert.ok(Math.abs(heightAt(x, d + 0.001) - heightAt(x, d - 0.001)) < 0.01);
  }
  assert.ok(
    obstaclesFor(0).every(
      (o) => o.d >= 100 || Math.abs(o.x - routeCenter(o.d)) >= 26,
    ),
  );
});
test("straight skiing accelerates, carving and braking shed speed, release accelerates again", () => {
  const straight = newRun();
  straight.speed = 16;
  const carve = { ...straight },
    brake = { ...straight };
  travel(straight, 1);
  travel(carve, 1, { steer: 1 });
  travel(brake, 1, { brake: true });
  assert.ok(carve.speed < straight.speed - 1);
  assert.ok(brake.speed < carve.speed);
  const opening = newRun();
  travel(opening, 3);
  assert.ok(opening.speed > 2);
  const slowed = newRun();
  slowed.speed = 12;
  travel(slowed, 1, { brake: true });
  const v = slowed.speed;
  travel(slowed, 2);
  assert.ok(slowed.speed > v);
});
test("distance is earned downhill, a pause cannot add distance, and speed stays finite", () => {
  const r = newRun();
  travel(r, 30);
  assert.ok(r.distance > 100);
  assert.ok(r.speed < 42);
  r.state = "paused";
  const before = { ...r };
  travel(r, 30);
  assert.deepEqual(r, before);
});
test("swept collision catches a rock between frames and ends the run only once", () => {
  const r = newRun();
  r.speed = 40;
  advance(r, {}, 0.1, [{ x: 0, d: 2, radius: 0.7, type: "rock" }]);
  assert.equal(r.state, "fallen");
  const before = { ...r };
  advance(r, {}, 1, []);
  assert.deepEqual(r, before);
});
test("fixed simulation produces equal results under 30, 60 and 120 fps scheduling", () => {
  const results = [];
  for (const fps of [30, 60, 120]) {
    const r = newRun();
    let accumulator = 0;
    for (let f = 0; f < fps * 6; f++) {
      accumulator += 1 / fps;
      while (accumulator >= STEP - 1e-10) {
        advance(r, { steer: f < fps * 2 ? 0.25 : 0 }, STEP);
        accumulator -= STEP;
      }
    }
    results.push(r);
  }
  assert.ok(Math.abs(results[0].distance - results[2].distance) < 1e-8);
  assert.ok(Math.abs(results[1].speed - results[2].speed) < 1e-8);
});

test("releasing the brakes recovers from a stop in deep snow on either side", () => {
  for (const side of [-1, 1]) {
    const r = newRun();
    r.x = side * 140;
    r.distance = 100;
    r.speed = 0;
    travel(r, 3);
    assert.ok(r.speed > 0.5);
    assert.equal(r.state, "running");
  }
});

test("the run narrows, bends, and has real raised banks", () => {
  assert.ok(routeHalfWidth(2200) < routeHalfWidth(0) - 10);
  assert.ok(Math.abs(routeCenter(350) - routeCenter(850)) > 30);
  for (const d of [100, 750, 1800])
    for (const side of [-1, 1]) {
      const center = routeCenter(d),
        outside = center + side * (routeHalfWidth(d) + 20);
      assert.ok(heightAt(outside, d) > heightAt(center, d) + 2);
    }
});
test("later sections have more on-run hazards, with room between encounters", () => {
  const hazards = (n) =>
    obstaclesFor(n)
      .filter((o) => o.id.includes(":hazard:"))
      .sort((a, b) => a.d - b.d);
  assert.ok(
    hazards(10).length + hazards(11).length >
      hazards(0).length + hazards(1).length,
  );
  for (let n = 0; n < 40; n++) {
    const items = hazards(n);
    for (let i = 0; i < items.length; i++) {
      const o = items[i];
      assert.ok(
        routeHalfWidth(o.d) - Math.abs(o.x - routeCenter(o.d)) - o.radius > 1.5,
      );
      if (i) assert.ok(o.d - items[i - 1].d > 16);
    }
  }
});
