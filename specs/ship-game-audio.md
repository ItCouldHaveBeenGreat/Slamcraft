# Sailing sound effects

- Use short, original, stylized non-musical sound effects: a punchy cannon/mortar report, lighter rapid-fire pop, torpedo launch, dull wooden hull impact, splash/explosion including boss/crew destruction, treasure pickup, countdown tick, starting signal and celebratory success signal.
- Play on shared TV/display and solo only, not remote controller phones. Include a persistent accessible sound on/off control on the shared display. Enable audio after a user gesture in accordance with browser autoplay restrictions; a locked or unavailable audio system must never block gameplay.
- Use confirmed simulation events; do not play sounds on aim, denied shots, or repeated snapshots. Limit combat audio to visible/nearby events, maintain a bounded short event history, ignore stale/replayed events on reconnect and new encounters, and cap overlapping/rate-limited sounds to avoid noisy volleys. Countdown cues play once per displayed number; start and success cues once per observed phase change.
- Lightweight local Web Audio synthesis is sufficient for this prototype; no external assets or service. The audio is cosmetic and never changes the simulation.
- Verify real launches (including bots/enemies), impacts, explosions, pickups, phase changes, no duplicate or blocked-shot sounds, no fog-of-war leaks, mute/unmute, and autoplay behavior. Test the static version and hosted shared display; playtest mix and loudness on phone/TV.

## Encounter music

- Add a single original, jaunty pirate-folk instrumental backing loop, approximately 16 seconds, compressed to a mono MP3 under 100 KB and checked directly into the repo as `games/sailing/encounter-music.mp3`. No vocals or external music services at runtime.
- Loop on the shared display/solo during the authoritative playing phase only. Use the existing sound toggle and gesture unlock, stop when paused/disconnected/finished/in intermissions, and restart when play resumes. Keep music lower than combat and feedback effects. Load/decode once per page and use a single looping Web Audio source; handle any fetch/decode/autoplay failure without breaking the game.
- Serve the asset from both static GitHub Pages and the hosted server; verify MIME, allowlisting, size, decoded duration, loop lifecycle and mute. Keep original generation files outside Git.
