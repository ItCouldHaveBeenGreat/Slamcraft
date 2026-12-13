# Mistakes and pitfalls

Add an entry when work on Slamcraft reveals a mistake or pitfall. Keep entries brief and specific so future sessions can recognize the situation and avoid repeating it.

Use a dated heading with a short title. Describe what happened, its effect, and the check or change that would have prevented it. Link to a relevant commit, issue, or spec when available. Leave recurring patterns here as evidence for future improvements to skills and project guidance.

## 2026-12-12 — A time multiplier alone does not establish playable pacing

We initially picked 100× before mapping a representative flight to real play time. At that rate, a 30-day simulated flight would take 7 hours and 12 minutes at the screen, so the multiplier alone could not tell us whether a shot would fit a play session. Before choosing a default rate, define an in-game journey and its real-time target, then measure it. The [solar system spec](specs/solar-system.md) records the Earth-to-Mars benchmark.
