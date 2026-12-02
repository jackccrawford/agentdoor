# DEEPLIGHT

*A bioluminescent descent.* A spectacular Three.js game built on **r185**.

You are a fragile light in dark water. Swim downward through fields of glowing
plankton, gathering bioluminescence to keep your own light from going out. The
deeper you go, the richer the light — and the more predators hunt you in the
murk. Their only tell is the warm glow of a lure in the black.

## Play

```bash
npm install
npm run dev      # http://localhost:5173
```

Then **DIVE**.

- **Steer** with the mouse — the creature banks and swims where you point.
- **Boost** by holding click or Space.
- **Eat the cyan light** to refill your bioluminescence. It is always draining.
- **Avoid the warm glow.** Each touch costs you light. At zero, the dark takes you.
- Plankton is worth more the deeper you are.

## Build

```bash
npm run build    # → dist/
npm run preview
```

## How it works

Pure Three.js, no asset files — every visual and every sound is generated at runtime.

| System | File | Notes |
|---|---|---|
| Renderer, fog, gradient backdrop, **bloom** post-processing | `src/world.js` | `EffectComposer → RenderPass → UnrealBloomPass → OutputPass`. Bloom strength tracks your remaining light, so dying literally dims the world. |
| The creature: steering, carried point-light, tentacles, bubble trail | `src/player.js` | Stable `YXZ` quaternion steering with pitch clamp; banks into turns. |
| The living water: instanced plankton, predators, collisions, recycling | `src/field.js` | `InstancedMesh` for plankton; objects recycle ahead as you pass so the field feels infinite. |
| Procedural sound: drone bed, collect blips, hit thuds | `src/audio.js` | WebAudio only — detuned oscillators, filtered noise, a tidal LFO. |
| HUD + screens | `src/hud.js` | |
| Game loop + state machine | `src/main.js` | |

### The look

"Spectacular" here is four Three.js strengths stacked: **emissive materials**
under **UnrealBloom**, thousands of **instanced** glowing particles, and
**exponential fog** that thickens and darkens with depth. The palette is
deliberate — cool cyan reads as *safe / food*, warm orange reads as *danger* —
so the player learns the rules through colour before reading a word.

## Difficulty

Depth (metres travelled) drives a single `0..1` difficulty value that raises
predator count and speed, thickens the fog, fades the distant surface light, and
multiplies plankton score. One number, escalating tension.

---

Built with Three.js r185 · Vite · 🪸
