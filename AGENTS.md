# Development guidance

Read [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) and [ROADMAP.md](ROADMAP.md) for project background. Read the relevant [spec](specs/README.md) and scan [mistakes.md](mistakes.md) before changing the project.

## Specs and mistakes

- Keep one concise, versioned Markdown spec per feature in `specs/`. Link it from the index so future sessions can find it.
- During planning, capture agreed behavior and mark open decisions. Ask about ambiguities that change the experience or implementation. For larger features or material gameplay/architecture changes, commit the agreed spec before implementation. For small, well-understood tweaks, update the spec and implement and test the change in a single commit. Keep specs current as decisions change and update them with code changes that alter agreed behavior.
- Record concrete development mistakes and process failures in [mistakes.md](mistakes.md). Examples include a regression introduced without adequate verification, a test that passed without exercising the intended behavior, or a broken deployment. Include the effect and a preventive check. Treat ideas, design tradeoffs, and tuning changes during planning as part of the spec discussion.

## Implementation

- Commit routine changes directly to `main` for user testing. Open a pull request when requested.
- Prioritize a usable mechanics sandbox over production architecture or visual polish.
- Keep the browser frontend and solo play compatible with static GitHub Pages hosting, including repository-relative paths. The AWS edition serves the frontend and WebSocket room relay from one origin as described in the [multiplayer spec](specs/multiplayer.md). Keep dependencies minimal.
- Keep world geometry and occupancy independent of Three.js, DOM, and gameplay rules. Keep rendering and editor controls separate from resource simulation. Extract modules when useful, not merely for abstraction.
- Do not bake power-specific concepts into the world model. Component types and mechanic parameters should be easy to change.
- Preserve integer coordinates, non-overlap, bounds checks, rectangular multi-cell objects and axis rotations. Test rotation, placement, movement and import validation.
- Prioritize phone usability. Distinguish taps from drags/pinches; provide explicit touch-accessible selection, movement and rotation controls; do not require keyboard modifiers.
- Inspect and test the existing HTML before assuming reported features work. Preserve existing layouts/save format where practical; document changes if necessary.
- Keep changes small and testable. Report what was actually tested and what remains unverified. Do not claim a deployment exists until verified.
- Resolve material gameplay rules in the feature spec before implementing them.
