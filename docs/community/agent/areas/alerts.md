# Alerts

Read this before changing how an alert fires, sounds, is seeded or is shown on the banner. Capture rules: AGENTS.md, "Alerts".
Moving the banner: [overlays.md](overlays.md).

- An early warning marks its hold as announced before anyone knows whether it sounds. If it did not (cooldown, alert gone), call
  `release_break`, or the mob gets neither sound. A swallowed warning is dropped, not said later.
- For every other early warning only a landing arms it. Any other match sounds at once.
- A fired alert is found by its id. An id that is gone or off is dropped; name and sound are the fallback for a frame with no id.
- Banner lines take their id from `makeAlertBannerIds`. Two firings in one millisecond with the same id would replace each other.
- A seeded alert that can fire for several things at once (Bazaar, respawn) starts with a cooldown of 0; the default 2 s drops the second
  one, voice and banner. The feature then fires each thing once itself.
- The Bazaar seed sets 0 wherever that alert has no cooldown stored, on every read. It relies on the editor always storing one.
- Cooldowns round the same way in the app and the engine; change both. The engine must not read the number as an integer: `2000.0` would
  read as absent.
- The main window's page plays every sound and voice. It is reloaded by itself once a minute at most; a second death inside that minute asks
  the player (`main/pageDied.ts`). Never add an automatic reload there: a page that dies as it loads would loop for ever.
- An empty list of Windows voices means "not yet", never "none": it can arrive later than any wait. Only an utterance that failed with no
  voice there says "no voices" (`lib/systemVoices.ts`). A GitHub runner has no voices, so there the list stays empty.
- A pattern is checked with JavaScript's `RegExp` and run by the engine's Rust matcher. `alerts_js_pattern.rs` puts it in Rust's spelling;
  `shared/enginePattern.ts` refuses what has none (lookaround, back-references). `tests/fixtures/alert-patterns.json` holds both sides to the
  same answers: a new rule needs a line there. Known difference: `\b` beside an accented letter.
