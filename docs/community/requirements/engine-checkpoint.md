# engine-checkpoint: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19). The
plan, the measurements and the owner's answers in full are in
[../plans/2026-12-05-engine-checkpoint.md](../plans/2026-12-05-engine-checkpoint.md).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-05 | owner (fork #20, perf-main-stall.md) | "we shouldn't be rereading the entire log if we can help it, for anything, ever"; the engine resumes where it left off instead of reading the whole 99-480 MB log at every launch. Asked with it: "As long as there is no negative wouldn't this require us to keep our own log or summary on disk? And what about things that need to do a 1 time te analyze like new features?" | built (P0 to P2): a launch resumes from the saved state and reads only what is new; any doubt means one full read. Rules: agent/areas/engine-and-log.md, "The fold checkpoint" |
| 2026-12-05 | owner (A1) | Build P0 to P2: "ok". | built; P2 on 2026-12-15 |
| 2026-12-05 | owner (A3) | One full read after every update: "is this engine checkpoint trying to eliminate reading the log on launch? if so, then sure 1 full read at launch is fine". | standing: any change to the engine is one full read |
| 2026-12-05 | owner (A4) | Every fight's full detail in the checkpoint: "that's fine, as long as it doesn't go into the archives unless it must, we should have summarized data for each archived log right?" | standing: the checkpoint is for the live log only and is deleted when that log is archived |
| 2026-12-05 | owner (A5) | "i don't want to lose functionality so whatever makes us not lose". | standing: the whole state is saved, no summaries-only mode |
| 2026-12-05 | owner (A6) | The format: "start with plain JSON". | built |
| 2026-12-05 | owner (A7) | When to write: "end of launch, we can't control when someone quits, and when i want to quit i don't want to wait for something to run". | standing: written once at the end of the launch read, never at quit |
| 2026-12-05 | owner (A8) | Dev builds verify every resume with a background full read. | built: the performance panel's "resume check" says "equal" or "differs" |
| 2026-12-05 | owner (A9) | Where it shows: "performance panel; users just want to play EQL and this shouldn't burden them". | standing: no message to the player |
| 2026-12-05 | owner (B1) | A binary format later, postcard + zstd (`../audits/2026-12-05-checkpoint-binary-format.md`), "as long as we are not sacrificing on too much performance here". | open: to be measured against the JSON numbers |
| 2026-12-22 | owner, on the 2026-12-22 competitor scan (plan `../plans/BASICALLY_DONE/2026-12-22-competitor-features.md`, queue item 8) | "Queue it all and do it all": catch-up reading: lines written while the app was closed (sessions played without it) are read on the next launch; check what the checkpoint and archive already do, prove it with a test, fix a gap at the root. | checked 2026-12-22, nothing to fix: a session played without the app is read on the next launch, whole or resumed (`engine/crates/engined/tests/checkpoint.rs`). The app attaches the most recently written log when it is newer than the saved one |
