# Sailing game helm and shared movement

## World and simulation

- Simulate ships and their interactions in a continuous two-dimensional plane on the authoritative Node.js server. Use Three.js to render the world in isometric 3D; decorative vertical geometry does not require a fully 3D physics simulation.
- The crew ship and enemy sailing ships share a movement model and configurable attributes: maximum speed, acceleration, turning speed and braking rate (see [attributes](ship-game-attributes.md)). The human helm and enemy AI provide movement intentions; the model advances actual position, heading and speed over time.
- Start with a hand-authored test corridor. Do not require wind, currents or procedural levels for the first movement prototype.

## Helm phone controller

- Use one large rectangular, thumb-operated latching two-axis lever, rather than a separate wheel and throttle or a target-heading joystick.
- Center represents a request to stop gradually, not an instantaneous stop. Moving the thumb upward from center commands acceleration; greater vertical displacement increases commanded acceleration until maximum acceleration near the upper edge. Acceleration increases ship speed up to its configured maximum; displacement does not directly set desired speed.
- Moving left or right from center commands left or right angular velocity. Greater horizontal displacement increases the commanded turn rate, up to the ship's configured maximum near the corresponding edge. Horizontal displacement does not set an absolute heading. Forward acceleration and steering act together when the thumb is displaced diagonally.
- The control should occupy a large portion of the usable phone screen, initially approximately 80% as a layout target, with the thumb reaching near the edges for maximum acceleration or turn rate. Do not demand precise taps or keyboard keys.
- With zero vertical displacement, gradually brake toward zero speed. On normal thumb release, retain both axes exactly where set and keep the visible indicator there; continue renewing this command while the page is focused and the role is active. The next touch/drag sets the lever to the new thumb position. Return it to center deliberately to request neutral braking. On pointer cancellation, unexpected capture loss, focus/visibility loss, connection loss, pause or encounter end, clear both axes and reset the indicator to center. Reconnect starts neutral; the existing authoritative input expiry remains the backup for lost updates. Downward displacement actively brakes; braking never reverses the ship in the first prototype. Allow turning while stationary, including left/right input while stopped. The center must not cause a stationary ship to accelerate or turn. Tune center deceleration and active braking response separately so downward input is a meaningful braking action; neither stops the ship instantaneously.

- Show actual authoritative ship speed prominently beside the helm role heading, in knots to one decimal place (1 world m/s = 3600/1852 knots). This is presentation-only; do not alter simulation speed or steering.

## Camera

- Begin with a ship-centered, fixed-world-orientation isometric display: the world does not rotate with the ship. Support a selectable rotating/follow-heading view in a later iteration rather than constraining the simulation or controls to one camera orientation.
- Camera-relative presentation and any orientation transformations belong to the client. The shared movement model does not depend on the camera.

## Open decisions

- Numerical center and active braking rates and response curves; whether turning rate depends on speed and whether heading and velocity are independent (drift). Initial values, input dead zone and input timeout. Reverse movement is not required initially.
- Linear units, numerical integration, collision shape and bounce response; see [combat](ship-game-combat.md) for agreed damage rules.
- Future camera toggle and zoom controls.

## Acceptance checks

- Press and hold at center on a stationary ship; verify no acceleration or turning. Move upward and verify speed increases over time, stronger displacement increases acceleration, and speed is capped.
- Move left/right and verify heading changes over time in the corresponding direction, with stronger displacement increasing angular rate up to its limit. Verify diagonal input can accelerate and turn together.
- While moving, release with a nonzero setting and verify the indicator, acceleration and turn command persist without holding a thumb. Touch/drag again and move to center to verify gradual braking to zero. Verify cancellation, blur, visibility loss and disconnect reset to neutral. Apply downward input and verify active braking to zero with no reverse motion. Verify a stationary ship can turn without translating. Establish numerical stopping benchmarks when rates are chosen. Test on touchscreens of different sizes so maximum input is near the edge and controls remain accessible.
- Drive an enemy using the same model and attributes as a human-driven ship. Assert identical movement under identical inputs and state.
- Verify the fixed-orientation camera follows the ship without rotating the world; changing presentation must not affect simulation.
