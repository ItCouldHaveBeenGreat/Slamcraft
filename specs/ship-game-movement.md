# Sailing game helm and shared movement

## World and simulation

- Simulate ships and their interactions in a continuous two-dimensional plane on the authoritative Node.js server. Use Three.js to render the world in isometric 3D; decorative vertical geometry does not require a fully 3D physics simulation.
- The crew ship and enemy sailing ships share a movement model and configurable attributes: maximum speed, acceleration, turning speed and braking rate (see [attributes](ship-game-attributes.md)). The human helm and enemy AI provide movement intentions; the model advances actual position, heading and speed over time.
- Crew terrain-only collision radius is 0.63 world units (30% below the previous 0.9); apply to reefs, islands and cliff bounds. Keep the 0.9 combat/ship-contact, mine, pickup and weapon launch radius unchanged, as well as rendered hull, enemy radii, damage and bounce response.
- Start with a hand-authored test corridor. Do not require wind, currents or procedural levels for the first movement prototype.

## Helm phone controller

- Default to a **world-heading joystick**. The phone shows a centered ship outline rotating with the authoritative ship heading, compass north up, and a circular target area. Drag the thumb in the direction the crew should sail (north/up, east/right, south/down, west/left). The angular direction specifies desired absolute heading, not angular velocity. Thumb distance from the center specifies acceleration, not speed: center requests gradual neutral braking, near the outer edge requests maximum acceleration in the chosen direction. Use a small radial dead zone (6% of radius) with a continuous ramp outside it. Clamp diagonal/outside input to the circle; use the same physical scale for both axes so the target heading matches the visible compass bearing.
- The authority converts the desired direction into the shortest angular turn at the ship's configured turn-speed limit on each simulation tick, stopping exactly at the requested heading without overshooting. Resolve a perfect 180° tie consistently to port. Acceleration remains radial even during a turn; the actual ship moves in its current heading, cannot instantly reverse, and retains the existing acceleration/speed/brake physics. A held direction becomes straight sailing once reached; no persistent spin. Center requests no turn and gradual braking. No reverse or active brake gesture in this mode.
- Retain the original rectangular turn/throttle lever as an explicit alternate **Turn + throttle** mode for playtesting. Its up/down axis remains acceleration/active braking, left/right remains angular velocity (including turning while stationary); its server input protocol remains supported. Default to **Direction** on each controller load. A compact toggle on the helm phone switches modes and clears the latched command to neutral immediately; never reinterpret an existing latch in the new mode. Torpedo steering remains unchanged.
- Both controls occupy a large usable thumb area and require no precision tapping. On normal thumb release, keep the visible indicator and renew the latched command while the page is focused and the role is active. Touch again to choose a new direction/setting; center to stop. Pointer cancellation, unexpected capture loss, focus/visibility loss, connection loss, pause, mode switch or encounter end resets the command and indicator to neutral. Reconnect starts neutral. Keep the existing 500 ms authoritative expiry, role authentication and pause rules. The server owns target-heading conversion for the new direction command; local solo uses the same authority.

- Show actual authoritative ship speed prominently beside the helm role heading, in knots to one decimal place (1 world m/s = 3600/1852 knots). This is presentation-only; do not alter simulation speed or steering.

## Camera

- Begin with a ship-centered, fixed-world-orientation isometric display: the world does not rotate with the ship. Support a selectable rotating/follow-heading view in a later iteration rather than constraining the simulation or controls to one camera orientation.
- Camera-relative presentation and any orientation transformations belong to the client. The shared movement model does not depend on the camera.

## Open decisions

- Further tuning of center and active braking, steering feel, and whether turning rate depends on speed or heading and velocity are independent (drift). Reverse movement is not required initially.
- Linear units, numerical integration, collision shape and bounce response; see [combat](ship-game-combat.md) for agreed damage rules.
- Future camera toggle and zoom controls.

## Acceptance checks

- Verify center, cardinal/diagonal bearings, wraparound around north, and a 180° reversal. Test radial acceleration, radial clamp, turn-speed limit, shortest turn, exact heading convergence, and no further turning after reaching a held direction. Confirm movement still follows actual heading during the turn and uses upgraded acceleration/turn speed.
- Verify release-to-hold, center braking, mode switch to neutral, cancellation, blur, visibility loss, disconnect, stale commands, role authorization and new encounter reset. Check both local and hosted controller command paths. Legacy turn/throttle behavior, active braking and stationary turning remain unchanged; torpedo controls unchanged. Test phone and split-screen pad geometry and actual heading indicator.
- Drive an enemy using the same model and attributes as a human-driven ship. Assert identical movement under identical inputs and state.
- Verify the fixed-orientation camera follows the ship without rotating the world; changing presentation must not affect simulation.
