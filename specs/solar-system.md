# Solar system prototype

## Scope

From the [landing lobby](multiplayer.md#landing-and-waiting-lobby), start a game to open a top-down solar system where a player can launch projectiles with a slingshot gesture and watch them curve under gravity. The simulation runs in the browser. The GitHub Pages edition supports solo play and the AWS edition adds multiplayer. If the spaceship builder is easy to preserve, make it available by direct URL at the project-relative `spaceship/` route. The solar system has no link to it.

One local player starts with an authorized launch site on Earth. Model a player's launch access as a collection of sites. Future players may have access to several bases. Multiplayer networking and base building are outside the prototype.

## World and camera

- Use real solar-system masses and orbits as the baseline. Move Mercury outward and compress orbital distances beyond Mars, adjusting orbital periods to the new distances, then halving the orbital speed of every orbiting body. Preserve the Earth-to-Mars orbital scale. Gravity assists are possible. Amplify gravity on probes for gameplay, with a 4× solar field and stronger planetary fields that still rank by mass. The boost leaves body orbits unchanged. Run the simulation at an accelerated rate and tune it against the flight benchmark below.
- Keep gravity, collision size, and display size independent. Planetary hit radii are larger than their real radii. Compress displayed sizes so Mercury remains a visible circle, Jupiter appears larger, and the Sun is largest. As a rough visual reference, Jupiter can appear three times Mercury's diameter and the Sun twice Jupiter's.
- The camera stays where the player puts it. Drag the map to pan, and use pinch or the mouse wheel to zoom. On an authorized launch site, a press and drag aims instead. If a second finger joins while aiming, cancel the shot and use the gesture for navigation.

## Aim and launch

1. Press an authorized launch site, pull back by dragging, and release to fire. Use the same gesture for touch and mouse.
2. On press, snapshot the launch site's position and orbital velocity in simulation coordinates. The snapshot stays fixed while the planets continue to move. On release, start from the captured position with the captured velocity plus the velocity imparted by the pull. The projectile experiences gravity from the bodies at their current positions throughout flight.
3. Launch opposite the pull. Longer pulls increase launch speed up to a configurable maximum. Show pullback visually and report strength in fictional thrust units. Shake the aiming indicator once strength reaches 90% of maximum.
4. Preview the first 200 simulation ticks of the trajectory by default. Calculate what would happen if the player released now, using the same starting state and physics as a live shot. Update the preview as the aim or the planets move. If a collision is predicted, mark the contact and draw a white dotted connector and ring to identify the target. The preview horizon is configurable per player for future upgrades.
5. Cancel a held aim when the configurable timer expires. Start with 15 real seconds. A new press takes a fresh snapshot from the launch site's current position and velocity.

## Flight and impact

- Players can keep launching while earlier projectiles are in flight. There is no initial limit on shot count or concurrent flights. The maximum launch speed limits what the gesture adds. There is no separate in-flight speed cap or speed-of-light mechanic.
- A hit on the Sun, a planet, or another collidable object removes the projectile and shows a poof at the impact point. A brief screen shake is optional. Damage, scoring, and other impact effects are open. Allow a projectile to exit its launch body's expanded hit radius before checking it against that body, so it can depart and still hit that body on a later pass.
- A projectile expires after a configurable lifetime, initially one simulated year. On expiry, remove it and show a poof at its current position.
- Keep maximum launch speed, preview horizon, projectile lifetime, and projectile collision radius independently configurable. Include projectile radius in collision checks so larger projectiles can hit more easily. The simulation rate, hold timeout, and body sizes are also tunable.

## Prototype checks

- Establish a repeatable Earth-to-Mars case with a recorded starting orbital state and direction. A maximum-power shot should hit Mars within 10 real seconds of release at the default simulation rate. Tune the rate and launch speed together. The baseline starts at J2000 day zero and fires at −20.55° from ecliptic +X. At 220,000× with a maximum launch velocity change of 0.117 AU per simulated day, the baseline reaches Mars in 6.31 real seconds.
- Hold an aim as Earth moves. Verify that the launch position and inherited velocity stay fixed. Verify that the preview updates with moving bodies and matches the start of a shot released from the same simulation state.
- Check that aiming, panning, and zooming work with touch and mouse. A pinch or aim timeout cancels without firing. Moving the camera during flight leaves the shot in flight.
- Launch a second shot while the first is in flight. Verify that collisions and lifetime expiry remove the appropriate projectiles and place the poof correctly.

The simulation rate, launch speed, and size scales will be tuned during implementation. The orbital data and numerical method are implementation choices subject to the flight and preview checks above.

## Probe durability

A new probe has 100 durability by default. Durability can change during flight. When probes collide, each deals damage equal to its current durability immediately before the collision. Apply both amounts together. A probe at zero durability is removed with a small explosion. An equal pair destroys both. A stronger probe survives with the difference and continues along its trajectory. A probe destroyed in flight cannot capture a body later. Probes sharing a launch point can depart before they collide. The host resolves collisions in multiplayer. The aiming preview predicts body impacts.
