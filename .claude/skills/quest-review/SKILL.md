---
name: quest-review
description: Run the AI review of the Quests tab's data (Haiku readers, Sonnet judges, overrides keyed to the wiki revision) with scripts/community/quest-review.sh. Use after every wiki delta (new and changed quest pages), when the owner asks to review quests with AI, to pre-analyse an era (Kunark), to write or re-check an owner override, or to see which overrides can retire.
---

# The quest review

The checklist. Detail, limits and troubleshooting: `docs/community/agent/QUEST_REVIEW.md`.

## Before

- It runs after every delta (owner): every new or changed in-era page is read, plus the pages another need signal names.
- The delta has run and `npm run build:quest-pack` after it. Work on the delta's branch, or on a branch off `main_community`.
- Cache only: zero wiki requests, no network. No script calls a model; you spawn the subagents.

## After a delta: the override re-check

The delta prints `quest-review.sh status` (offline); every override (AI, owner, log) whose page revision moved is named there.

1. AI overrides: the normal run below sends them to a reader; the result retires or rewrites them.
2. Owner and log overrides: `prepare --recheck` reads them again (with `--pages`, a named one even at its current revision). The normal run, judge and
   `finish` follow.
3. `finish` prints one line per page: `owner/log override read again, <page>: ... retired` or `... replaced by an AI override (reason; note)`. List each to the
   owner with its edit link and "still needed" or "retirable". A flagged reading never replaces the owner override.
4. `bash scripts/community/quest-review.sh loss --base=main_community`. When the rewrite drops steps the owner override carries, put the owner override back
   from git and stamp it with `owner --page="<title>" --keep`.

## Run it

```
bash scripts/community/quest-review.sh status                 # what is due, per signal and era
bash scripts/community/quest-review.sh prepare                # or --recheck after a delta; --era=<era> --audit=0 for one era
```

1. `prepare` prints the batches, the input tokens and the next step. Before a big run tell the owner
   the figure, and that real use is 10 to 20 times it.
2. Spawn one **Haiku** subagent (`model: haiku`) per batch in `scripts/sources/cache/quest-review/todo/BATCHES.json`, every batch at once, with
   `scripts/sources/quest-review/READER.md` and that batch's files (prompt in QUEST_REVIEW.md, "The loop"). Wait for all of them.
3. `bash scripts/community/quest-review.sh compare`.
4. Spawn one **Sonnet** subagent (`model: sonnet`) per batch in `scripts/sources/cache/quest-review/judge/BATCHES.json` with `JUDGE.md`. None listed: skip.
   **The prompt names the batch and its files and adds nothing about the output's shape:** JUDGE.md is the contract (a prompt that said "write empty
   lists" wiped 59 say lines).
5. `bash scripts/community/quest-review.sh finish` (collect, pack build, validate-data, the focused tests, the files to commit).
6. Commit by name with the data: `scripts/sources/quest-review/`, `docs/community/ai-usage/ledger.jsonl`, the `quest*.json` pack files
   and `scripts/sources/cache/quest-pack/` when it changed. Merge as usual.

## Flagged pages

- Malformed or missing output: the rules stand. Retry once with `prepare --pages="<page>" --fresh` and one new reader, telling it what was wrong, then leave it.
- A name rejected by validation (`not on the page`): an invention. Never hand-edit it in. Report it.
- `unresolved` (`not in our data`, or a count dropped): advice; the override stands. Pass the list to the owner: usually a Wiki Gaps row.
- A misspelling (`Seamus Felligan` for Shamus Felligan): plain slips are settled by rule; the rest are a reader's `spellings` claim.
  `npx tsx scripts/quest-unresolved.mts` ends with the likely misspellings and the `prepare --audit=0 --pages=...` line that reads their pages.

## After a change to the bar or the decide rules

`bash scripts/community/quest-review.sh redecide` once (no model), then `npm run build:quest-pack`, `bash scripts/community/quest-review.sh loss` (must say lost 0, or the
LOST lines go to the owner), and commit the changed review files and the pack. The bar: QUEST_REVIEW.md, "THE BAR".

## After a change to `rulesHash`'s definition

`bash scripts/community/quest-review.sh rehash` once, commit the re-stamped review files; read the pages it lists again with the `prepare --pages=...` line it
prints. Never to paper over a rule change.

## Owner overrides and the log

- `bash scripts/community/quest-review.sh owner --page="<title>" --file=<json>` (shape in QUEST_REVIEW.md).
- Page moved: `prepare --recheck` reads it again under the policy below. `owner --page="<title>" --keep` when the owner says it still holds, or when the new
  reading loses steps it carries (above).
- What a player reported goes in the owner's observations store too, with a test (QUEST_REVIEW.md, "Owner overrides").

## The override policy (owner)

> "generally we want to eventually fall back to not using ANY override and use the WIKI guides. The overrides are only in [case] the ai reviews find gross (large) issues, or things that are not parsing correctly from our parser."

- The default is no override: the app uses the wiki guide as the parser reads it.
- Keep or write one only for a gross difference or a parse failure. Say exactly which in its `note`.
- A stale owner override: read the page again (`prepare --recheck --pages="<title>"`, reader, `compare`, judge if listed, `finish`). No gross difference and no
  parse failure: leave it retired.
- A minor slip, a spelling or a wording is a wiki fix (`wikiFix`) or a parser rule, never an override.
- A page that contradicts itself: the newest edit wins (owner); the judge file's `newerLines` says which lines are newer; neither side newer: the Checklist. A
  walkthrough passage the owner rules out is left out of the Wiki guide by an owner override's `guideCuts`.
- A parse failure the parser could read is reported with the page and its eqlwiki edit link, never covered by a silent override.

## Report to the owner

- The counts line, retired pages, the audit's error rate, the patterns worth a parser rule.
- Every live override: page, reason, note, its `unresolved` names, then its eqlwiki edit link on its own line **above** the `wikiFix` text and its
  `wikiFix (spelling)` lines. The owner's re-check list (owner or log overrides whose page moved).

## Never

- No model call from a script, no network, no wiki request.
- Never apply or hand-edit a stale override (another revision); never edit a review file by hand except an owner override the owner asked for.
- Never drop an owner or log override silently: list it for a re-check.
- Never skip the review after a delta. Only if it cannot run does a release ship without it: a changed page then shows its rule-read version.
