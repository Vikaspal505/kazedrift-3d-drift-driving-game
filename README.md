# KazeDrift — Free 3D Drift & Street Driving Game

![KazeDrift Banner](meridian.jpg)

**KazeDrift** is a free, open-world **3D browser drift & street driving game** built with **Three.js** and WebGL. Drive a widebody **BMW M8 Competition** through the scenic roads of **Kitano Valley, Kasumi Pass, and Shinmachi** — featuring real-time vehicle deformation, detachable parts, explosive Nitro boost, Police AI pursuit, destructible roadside props, organic wind-driven smoke physics, and full desktop + Android mobile touch & gamepad support.

---

## Features

- **Extreme Acceleration & Nitro Boost** — 3 live drive modes (`SPORT`, `RACE`, `DRIFT`), reaching **550+ km/h** (`616 km/h` in RACE mode with Nitro).
- **Real-Time Vehicle Damage & Deformation** — 15 tracked damage zones, 5 progressive damage levels (`L1–L5`), vertex mesh crumpling, cracked spiderweb windshield, wheel misalignment, engine failure, and **instant repair (`V`)**.
- **Detachable Car Parts with Bounce Physics** — Front bumper, rear wing, rear diffuser, headlights, taillights, side skirt, right fender, side mirrors, hood/trunk debris, and extreme wheel detachment.
- **Organic Wind-Driven Smoke & VFX** — Multi-lobe soft cloud textures, dynamic weather-synced wind simulation, slipstream stretching, white drift tyre smoke, crash dust, and persistent tire skid marks.
- **Police AI Pursuit & Traffic Signals** — 3 patrolling/pursuing Police Interceptors with flashing red/blue lightbars, distance-attenuated Web Audio sirens, and 4 cycling intersection traffic signals.
- **Destructible Roadside Environment** — 66 interactive props (traffic signs, safety cones, construction barriers, bins, crates, streetlights, wooden fences).
- **10-Gate Checkpoint Time Trial & Speed Traps** — Rotating radar minimap, drift combo scoring (`x1–x5`), highway speed traps, and local personal-best **Records**.
- **Cross-Device Ready** — Desktop keyboard (`WASD` + Arrow keys), Gamepad API controllers, and dedicated **Android / mobile touch controls** with adaptive performance scaling and Web App Manifest (`manifest.json`).
- **Dynamic Weather & Lighting** — 6 real-time presets (`After Rain`, `Clear`, `Sunset`, `Downpour`, `Fog`, `Blue Hour`) with quick live cycling (`Q`).

---

## Controls

| Key | Action |
| :--- | :--- |
| `W` / `ArrowUp` | Accelerate / Gas |
| `S` / `ArrowDown` | Brake / Reverse |
| `A` / `ArrowLeft` | Steer Left |
| `D` / `ArrowRight` | Steer Right |
| `Shift` | Nitro Boost (driving) / Sprint (walking) |
| `Space` | Handbrake / Drift |
| `G` | Cycle Drive Mode (`SPORT` / `RACE` / `DRIFT`) |
| `U` | Cycle 3D Neon Underglow |
| `V` | Repair BMW & Reset Props |
| `T` | Start / Cancel 10-Gate Time Trial |
| `Q` | Cycle Weather Preset |
| `E` | Car Horn (hold) |
| `K` | Save PNG Photo Snapshot |
| `C` | Switch Camera (Chase / Cockpit) |
| `L` | Toggle Headlights |
| `F` | Enter / Exit BMW |
| `R` | Reset to Road (driving) / Find BMW (walking) |
| `M` | Map & Fast Travel |
| `Esc` | Pause Menu |

Standard USB/Bluetooth **gamepads** and **mobile touch controls** are also supported out of the box.

---

## Run Locally

```bash
python tools/serve.py
```

Then open **http://localhost:8000** (or `http://<your-PC-IP>:8000` on your phone over the same Wi-Fi).

---

## Built With

- **Three.js** (WebGL 2, GLTF/GLB, custom GLSL shaders)
- **Web Audio API** (synthesized engine, horn, siren, crash & nitro SFX)
- **Vanilla ES Modules, HTML5 & CSS3**
