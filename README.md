# Slamcraft

## Solar system prototype

Choose **Play vs. Bot** or **Host Multiplayer** from the landing lobby. In a game, pull back from Earth and release to launch. Drag elsewhere to pan. Pinch on touchscreens or use the mouse wheel to zoom. Use **Full system** to see the outer orbits and **Center Earth** to return to the launch site.

The map uses a planar approximation of J2000 mean orbits with Mercury moved outward and the outer system compressed and integrates boosted projectile gravity from the moving bodies. The asteroid belt includes Ceres, Vesta, Pallas, and Hygiea as individual targets. Display sizes and hit radii are scaled independently. The default clock runs at 220,000×. The [prototype spec](specs/solar-system.md) defines the Earth-to-Mars pacing benchmark and launch settings. [NASA JPL orbital elements](https://ssd.jpl.nasa.gov/planets/approx_pos.html) · [NASA JPL physical parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html)

Run the simulation, grid, and power checks with `node --test --test-reporter=spec`.

## Multiplayer

The AWS edition serves the game, room API and WebSocket relay from one HTTPS origin. The host browser runs the simulation. The static GitHub Pages edition offers solo play.

### Local development

With Node.js 22 or newer, run `npm install`, then `npm start`. Open `http://127.0.0.1:8787/` in two browser sessions. Select **Host Multiplayer** in the first, follow its invite link in the second, and mark the guest **Ready**. The host can then select **Start Game**. Run `npm test` for model and live WebSocket integration checks.

### AWS deployment

Run one Node instance on Lightsail. Point the game hostname at the instance and terminate HTTPS with a reverse proxy such as Caddy. Proxy the whole origin, including WebSocket upgrades, to `127.0.0.1:8787`. Set `SLAMCRAFT_ORIGIN` to the exact HTTPS origin, for example `https://play.example.com`. Run `npm install --omit=dev` and `npm start` under your service manager. The default listener is loopback. Override `PORT` only if the proxy is configured for a different port.

Room state lives in memory. A service restart closes current rooms. Guests have 30 seconds to reclaim a seat. The host has a 45-second heartbeat grace period, and rooms expire after two hours.

## Spaceship Grid Lab

Open the original builder at the project-relative [spaceship/](spaceship/) route.

Slamcraft is a static 3D editor for arranging components on a 30 × 30 × 30 grid.
Tap the active layer in **Place** mode or tap a block in **Select** mode. Drag
to orbit, pinch to zoom, and use the build-layer controls to stack components.
Selected blocks can be moved, rotated, or deleted. **Export JSON** and
**Import JSON** save and reload layouts.

## Power

Load **Power example**, then select either engine. The wire-fed engine receives
30 power per tick and runs at 100%. The hull-fed engine receives 6 and runs at
20%. Delete a transmitter and undo the deletion to see the engine lose and
regain power. In the same example, select the battery and tap **Step 1 second**
to charge it. Delete the reactor to see the battery supply the wire-fed engine.
Each battery stores up to 200 J, accepts up to 30 W, and delivers up to 20 W.
At 90% charging efficiency, 30 J of input stores 27 J. Discharge has no storage
loss. Intermediate blocks still apply their transmission losses. Layout exports
include stored charge. The inspector shows power rates for the next step.

Imports from the old 12-cell grid retain their existing reactor
footprints. Newly placed reactors are 3 × 3 × 3.

Face contacts connect automatically. A block's forwarding capacity is shared
across routes and its efficiency reduces the power it forwards. Consumers split
shared capacity in proportion to demand. The solver uses the least-loss route
available at each allocation step and can switch to another when a route fills.
Earlier allocations remain in place, so some complex networks could benefit
from a different overall routing. Calculations run in a browser worker after
layout edits. The Objects panel shows the latest solve time.

## GitHub Pages

In **Settings → Pages**, choose **Deploy from a branch**, then **main** and
**/ (root)**. The editor uses repository-relative assets and loads Three.js
0.169.0 from jsDelivr. No build step is required.

The grid model lives in `world.mjs`, the Three.js view in `renderer.mjs`, and
the editor controls in `editor.mjs`. Run the model and power checks with
`node --test --test-reporter=spec`.
