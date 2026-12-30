# Sound

- Only effects, no music and no background. Direction: dark and heavy.
- `audio/synth.ts` computes samples without browser functions; `audio/recipes.ts` mixes each effect from layers (strike, body, bass, tail) in several versions. `finish` gives all of them the same loudness, so `level` alone decides how loud an effect is.
- `audio/cues.ts` lists every `GameEvent`; an empty list is silent on purpose. A new event or tower kind fails `tsc` until it is decided.
- `audio/mixer.ts` plays them: buses (`shot`, `body`, `big`, `near`), echo, ducking under `big`, limiter. `Crowd` makes frequent sounds quieter, so forty towers are hardly louder than four.
- A worker computes all sounds after the first gesture (about two seconds); until then a missing sound is skipped.
- Devices run at 44.1, 48 or 96 kHz. The browser converts ordinary buffers, but the echo of a `ConvolverNode` must have the rate of the context (`resample`). Sound starts and wakes on every kind of gesture, because Safari only accepts a lifted finger.
- After changing a sound run `npm test` and `sound-check.ts`, then listen on `/sounds.html`: measurements do not tell whether it sounds good.
