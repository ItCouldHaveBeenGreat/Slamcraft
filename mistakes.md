# Development mistakes

Record concrete development errors and process pitfalls that could recur. Examples include an introduced bug, a test that passed without testing the intended behavior, or a deployment mistake. Design exploration, changes of direction, and tuning choices belong in the spec or planning discussion.

Use a dated heading with a short title. Describe what happened, its effect, and the check or change that would have prevented it. Link evidence when available. Review recurring patterns when improving project guidance or skills.

## 2026-12-12 — An arbitrary flyby assertion rejected valid motion

The first Jupiter flyby test used an impulse threshold without deriving it from the fixture. It failed even though the simulated probe was measurably deflected by Jupiter. The test now compares the measured deflection with an upper bound on what the Sun alone could produce during the tested tick. Derive numerical assertions from the fixture and the behavior the test needs to distinguish.

## 2026-12-12 — The solar disk and collision boundary disagreed

The Sun kept a fixed screen radius while collision checks used a radius in world coordinates. At low zoom, a shot could cross the visible disk without hitting. Draw collision-critical boundaries from the same world radius used by collision checks, and verify fast crossings as well as changes in zoom.

## 2026-12-12 — A reconnect check matched two UI surfaces

The browser check queried every player color chip after the leaderboard added a second set. A valid reordering by Boost then failed the reconnect assertion. Scope identity checks to the room roster and verify leaderboard order separately from player identity.

## 2026-12-13 — Landing controls appeared before their handlers were attached

An early click on Play vs. Bot was lost while the browser was still loading its modules. Render action buttons disabled until their handlers are installed. Browser checks can then wait for the enabled state before exercising them.

## Pipeline synthesis passed with an undeclared bootstrap dependency

The pipeline template parsed as JSON in CI, but the default CDK synthesizer added an SSM parameter that does not exist in an unbootstrapped account. CloudFormation rejected stack creation. Use the bootstrapless synthesizer for this asset-free stack and check the generated template for bootstrap references in CI.

## The site unlock test used a query string for room invites

Room invites use URL fragments, which browsers omit from HTTP requests. The initial unlock test used a query string and passed even though a real invite would be lost after login. Check the actual link generator and cover the fragment round trip in the site access test.

## Sailing reconnect assertion assumed every tick was broadcast

The first live reconnect test asserted that the first resumed snapshot had exactly the paused elapsed time. At a 30 Hz simulation and 15 Hz snapshot cadence, a valid resumed snapshot may already contain a tick. Verify elapsed time remains fixed across paused snapshots, then bound the first resumed snapshot by the broadcast cadence.

## 2026-12-27 — Supply ship ram could lack terrain contact bookkeeping

Supply ships intentionally skip the ordinary enemy terrain movement pass, but a crew/supply collision still resolves terrain contact for both hulls. The old lookup assumed the supply ship already had a contact set and could throw. Initialize contact bookkeeping lazily for any body passed to terrain resolution; verify a ram against a noncombat supply ship.


## 2026-12-28 — Sailing refactor omitted Caddy routes

The refactor added browser-relative modules to the Node static allowlist but not to the Caddy HTTPS proxy allowlist. The hosted page could load its HTML while the module graph was blocked with 404 responses; neither start button was initialized. Node-only HTTP/WebSocket tests missed the proxy layer. Check every transitive browser import against both allowlists in CI, fetch all shipped Sailing modules through authenticated HTTPS during release verification, and show a startup error if importing the frontend fails.
