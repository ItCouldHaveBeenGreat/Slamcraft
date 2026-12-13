# Slamcraft

## Solar system prototype

Choose **Play vs. Bot** or **Host Multiplayer** from the landing lobby. In a game, pull back from Earth and release to launch. Drag elsewhere to pan. Pinch on touchscreens or use the mouse wheel to zoom. Use **Full system** to see the outer orbits and **Center Earth** to return to the launch site.

The map uses a planar approximation of J2000 mean orbits with Mercury moved outward and the outer system compressed and integrates boosted projectile gravity from the moving bodies. The asteroid belt includes Ceres, Vesta, Pallas, and Hygiea as individual targets. Display sizes and hit radii are scaled independently. The default clock runs at 220,000×. The [prototype spec](specs/solar-system.md) defines the Earth-to-Mars pacing benchmark and launch settings. [NASA JPL orbital elements](https://ssd.jpl.nasa.gov/planets/approx_pos.html) · [NASA JPL physical parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html)

Run the simulation, grid, and power checks with `node --test --test-reporter=spec`.

## Multiplayer

Multiplayer hosts a shared simulation in one browser. The room service handles invites and connection setup. A managed TURN relay carries game data between the host and guests. Production clients use relay-only WebRTC.

### Local development

Run `node multiplayer/server.mjs` and open `http://127.0.0.1:8787/`. Provide real TURN credentials to exercise the relay. For a same-computer test without TURN, set `SLAMCRAFT_LOCAL_DIRECT=1` before starting the service, then open the address in two browser windows. This test mode is restricted to the loopback listener. Create a room with **Host Multiplayer** in the first window and open the copied invite in the second. As the guest, select **Ready**, then select **Start Game** in the host window.

### Deploy the room service

Run `node multiplayer/server.mjs` on a Node.js host behind HTTPS. Use one instance for this prototype, since room membership lives in memory. Configure these environment variables on the service.

| Variable | Value |
| --- | --- |
| `HOST` | Listener address. Use `0.0.0.0` if the hosting platform requires it. |
| `PORT` | Listener port, often assigned by the hosting platform. Defaults to 8787. |
| `SLAMCRAFT_ORIGINS` | Comma-separated frontend origins allowed to access the room service. For GitHub Pages, use `https://itcouldhavebeengreat.github.io`. |
| `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` | Cloudflare Realtime TURN key ID and secret. The service exchanges them for time-limited browser credentials. |

Set `signalingOrigin` in [multiplayer/config.mjs](multiplayer/config.mjs) to the public HTTPS origin of the service. The default configuration leaves online rooms unavailable on GitHub Pages until this origin is set. Keep the TURN secret in service environment variables. [Cloudflare TURN credential setup](https://developers.cloudflare.com/realtime/turn/generate-credentials/)

Rooms expire after two hours, immediately when the host ends the room, or after 45 seconds without a host heartbeat. Guests have 30 seconds to reclaim a disconnected seat. A service restart closes existing rooms.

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
