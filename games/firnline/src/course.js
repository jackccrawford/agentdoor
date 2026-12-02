export const CHUNK = 320;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function hash(x, z, seed = 0) {
  let n =
    Math.imul(x | 0, 374761393) ^
    Math.imul(z | 0, 668265263) ^
    Math.imul(seed, 69069);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
export function noise(x, z) {
  const a = Math.floor(x),
    b = Math.floor(z),
    u = smooth(x - a),
    v = smooth(z - b);
  const low = hash(a, b) * (1 - u) + hash(a + 1, b) * u;
  return (
    low * (1 - v) + (hash(a, b + 1) * (1 - u) + hash(a + 1, b + 1) * u) * v
  );
}
export function fbm(x, z, octaves = 5) {
  let n = 0,
    w = 0.5;
  for (let i = 0; i < octaves; i++) {
    n += w * noise(x, z);
    x = x * 2.03 + 17;
    z = z * 2.03 + 9;
    w *= 0.5;
  }
  return n;
}
export const progression = (d) => 1 - Math.exp(-Math.max(0, d) / 900);
export const routeCenter = (d) =>
  (0.3 + 0.7 * progression(d)) *
  (52 * Math.sin(d / 180) + 26 * Math.sin(d / 440));
export const routeHalfWidth = (d) =>
  30 - progression(d) * (14 + 4 * (0.5 + 0.5 * Math.sin(d / 95)));
function drop(d) {
  if (d < 0) return 0.19 * d;
  return 0.19 * d + 0.13 * (d - 650 * (1 - Math.exp(-d / 650)));
}
export function heightAt(x, d) {
  const r = Math.abs(x - routeCenter(d));
  const edge = Math.max(0, r - routeHalfWidth(d));
  const berm = 6 * (1 - Math.exp((-edge * edge) / 400));
  const flank = smooth(clamp((r - 110) / 1400, 0, 1));
  const ridges = Math.pow(
    1 - Math.abs(2 * fbm(x * 0.0013, d * 0.0011, 5) - 1),
    3,
  );
  const shoulder = 180 * (1 - Math.exp((-r * r) / 1300000));
  const peaks = flank * (500 + ridges * 850);
  const roll = 1.8 * Math.sin(d / 54) + 0.65 * Math.sin(d / 23 + x * 0.012);
  const detail =
    fbm(x * 0.028, d * 0.028, 3) -
    0.45 +
    flank * (fbm(x * 0.012, d * 0.012, 4) - 0.45) * 36;
  return 900 - drop(d) + berm + shoulder + peaks + roll + detail;
}
export function gradientAt(x, d) {
  return {
    x: (heightAt(x + 1, d) - heightAt(x - 1, d)) / 2,
    d: (heightAt(x, d + 1) - heightAt(x, d - 1)) / 2,
  };
}
// Each section is reproducible and its geometry is shared by rendering and collision.
export function obstaclesFor(section) {
  const items = [];
  const add = (id, type, d, offset, size) =>
    items.push({
      id: `${section}:${id}`,
      type,
      d,
      x: routeCenter(d) + offset,
      size,
      radius: type === "rock" ? size * 0.85 : 0.5,
      rotation: hash(section, items.length, 7) * Math.PI * 2,
    });
  // Irregular, staggered treelines make the changing width and bends readable.
  for (let row = 0; row < 16; row++)
    for (const side of [-1, 1]) {
      const d =
        section * CHUNK + 6 + row * 20 + hash(section, row, side + 10) * 9;
      const edge = routeHalfWidth(d) + 3 + hash(section, row, side + 12) * 5;
      add(
        `edge:${row}:${side}`,
        "tree",
        d,
        side * edge,
        8 + hash(section, row, side + 14) * 5,
      );
      if (row % 2 === 0)
        add(
          `forest:${row}:${side}`,
          "tree",
          d + 7,
          side * (edge + 9 + hash(section, row, side + 16) * 17),
          9 + hash(section, row, side + 18) * 6,
        );
    }
  // Hazards are separated downhill; every encounter leaves room for a turn.
  for (let row = 0; row < 12; row++) {
    const d = section * CHUNK + 14 + row * 26 + hash(section, row, 20) * 9;
    if (d < 100 || hash(section, row, 21) > 0.48 + 0.46 * progression(d))
      continue;
    const offset = (hash(section, row, 22) * 2 - 1) * routeHalfWidth(d) * 0.65;
    const type = hash(section, row, 23) < 0.7 ? "rock" : "tree";
    add(
      `hazard:${row}`,
      type,
      d,
      offset,
      type === "rock"
        ? 1.4 + hash(section, row, 24) * 1.3
        : 8 + hash(section, row, 24) * 3,
    );
  }
  return items;
}
