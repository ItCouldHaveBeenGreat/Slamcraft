# Development mistakes

Record concrete development errors and process pitfalls that could recur. Examples include an introduced bug, a test that passed without testing the intended behavior, or a deployment mistake. Design exploration, changes of direction, and tuning choices belong in the spec or planning discussion.

Use a dated heading with a short title. Describe what happened, its effect, and the check or change that would have prevented it. Link evidence when available. Review recurring patterns when improving project guidance or skills.

## 2026-12-12 — An arbitrary flyby assertion rejected valid motion

The first Jupiter flyby test used an impulse threshold without deriving it from the fixture. It failed even though the simulated probe was measurably deflected by Jupiter. The test now compares the measured deflection with an upper bound on what the Sun alone could produce during the tested tick. Derive numerical assertions from the fixture and the behavior the test needs to distinguish.
