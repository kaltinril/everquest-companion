// THE SHAMAN HEAL-OVER-TIME LADDER: THE STUB, FILLED IN FROM THE LOG (JOS-318).
//
// One drift class of the corrections overlay, in its own file for the reason `spellCorrectionsSubjects.ts`
// is in its own file: `spellCorrectionsList.ts` is where the argument for a family lives, and that
// file carries a code-mass ceiling shared with nothing. READ THAT FILE'S HEADER FIRST — the evidence
// bar, the five drift classes and the idempotence rules are stated there and every entry below is
// held to them. `spellCorrections.ts` is the mechanism; this list is appended to the same pass.
//
// ─────────────────────────────────────────────────────────────────────────────
// THE REPORT (01KZZXVW888E09C088QBRD5HCD, v0.27.0, a shaman): "Slugs healing audio trigger not
// working. Tortoise Healing works, but even when manually changing the spell name regex to Slugs,
// the audio trigger doesn't go off." Both halves of that sentence are the same fact, and the
// reporter had isolated it better than the report knew: the two spells are ADJACENT RANKS OF ONE
// LADDER — Snails 14 → Tortoises 28 → Slugs 42 → Sloths 50 — and the wiki filled the messages in for
// exactly one of them.
//
//   Tortoises Healing  msgCastOnYou `You being to feel healed by the tortoise.` (the game's own
//                      typo, captured faithfully) and msgWearsOff `You feel the tortoise spirit
//                      depart.` — so it earns `landsOnYou` and `wearsOff`, and it fires.
//   Slugs Healing      msgCastOnYou `You .`, msgCastOnOther `Someone .`, and no wear-off at all —
//                      the scrape stubs `applyPlaceholderMessages` blanks at load. So the spell is
//                      in NO message table, no landing and no wear-off event is ever emitted for it,
//                      and NOTHING the user types into a `where.spell` matcher — a literal, a
//                      regex, any spelling of "Slugs" — can match an event that does not exist.
//                      That is why hand-editing the pattern changed nothing, and it is the defect.
//
// THE RANK WAS NEVER THE PROBLEM, and the ticket asked. `You begin casting Slugs Healing VII.` folds
// to the same line key as `Slugs Healing` (JOS-259), and the heal-over-time tick line prints the
// bare name anyway; tests/rankBlindSpellAlerts.test.mts pins both on this reporter's own lines.
//
// THE EVIDENCE LOG IS THE OWNER'S OWN — whole-log `eqlog_Primitive_freeport.txt`, 1,732,267 lines,
// measured 2026-08-14. The reporter's slice agrees with it line for line and is cited where it adds
// the first-person half, but no count here depends on it. The wiki forms `You .` and `Someone .`
// occur ZERO times in that log, which is rule 1 read for a stub: a placeholder is not a sentence the
// game has ever printed.
//
// THE ORDER MAKES THIS POSSIBLE, and it was written down before it was needed. `loadSpellDb` runs
// the corrections overlay BEFORE the placeholder pass precisely so a correction that replaces `You .`
// with the line the game really prints wins, rather than being blanked out from under itself and
// reported stale (spellDb.ts's load-order comment says so). These are the first entries to use it.
//
// SLOTHS HEALING IS CORRECTED ON A PLAYER'S REPORT (fork issue #66, 2026-12-31). It carries the same
// two stubs, and until then it waited for a sample. The report says it never shows in the buff list
// while Slug's Healing does, which is what two stubs do. NO LOG HERE HOLDS ITS LINES: the words are
// the client's own (`spells_us_str.txt` id 74068). That file has matched the log on all three
// sentences of each of the other three rungs, so its words are read and not extrapolated.
//
// THE GAME FIXED ITS TYPO IN TWO STEPS. `You being to feel healed by the ...` became `begin` for the
// slug first (logged 2026-11-20), and for the snail, the sloth and the tortoise in the client files
// of 2026-12-14 (they still said `being` in those of 2026-12-09). One spell has one sentence here, so
// a log from before that date no longer lands a snail or a tortoise on you, as with the slug.
//
// THREE TAILS ARE MINTED HERE, and they are held to the same rule the subject sweep states: a restored
// suffix must be ABSENT from the cast-on-other table or byte-identical to one already in it, never a
// partial overlap. ` is healed by the spirit of the {slug,snail,sloth}.` are new, nothing in the table is a
// suffix of any and none has one as a suffix, and the lines they claim classify as `unknown`
// today — so nothing is taken from another classifier. `Tortoises Healing`'s own version of the same
// sentence lost only its SUBJECT and is corrected in `spellCorrectionsSubjects.ts`, where that class
// lives.

// THE NAMES ARE THE WIKI'S, and it moved them. The prose above keeps the ticket's spelling; the
// entries below name each row as the scrape spells it, which since the 2026-12-20 delta is the
// possessive (`Slug's Healing`, `Snail's Healing`; `Tortoise's Healing` in the subject sweep). A
// correction matches its row by exact name in both the app and the engine sidecar, so a further
// rename lands in `unknownSpells` and fails tests/spellRemovals.test.mts rather than going quiet.

import type { SpellCorrection } from './spellCorrections'

export const HEALING_LADDER_CORRECTIONS: readonly SpellCorrection[] = [
  {
    spells: ["Slug's Healing"],
    field: 'msgCastOnYou',
    from: 'You .',
    // The game said `being` until a patch between 2026-08-14 and 2026-11-20 fixed the typo.
    to: 'You begin to feel healed by the slug.',
    attribution: 'cast',
    evidence:
      'Since the patch: 16 owner-log lines of `You begin to feel healed by the slug.` (2026-11-20 to 2026-12-02), 14 of them 0-3 s after a Slugs Healing cast, 0 of `being` in that log; the client`s spells_us_str.txt id 74067 agrees. Before it, the first evidence log: 14 lines of `You being to feel healed by the slug.`, 0 of the wiki stub. The owner never casts this line himself (0 own casts), so the cast anchor is third-person and abundant: 27 `Dranix begins casting Slugs Healing IV.`-shape lines, and 248 `<X> healed <Y> over time for N hit points by Slugs Healing.` ticks that name the spell outright. Reporter slice 01KZZXVW888E09C088QBRD5HCD adds the first-person half: 12 `You begin casting Slugs Healing VII.` casts, each followed 1-4 s later by this exact sentence. The DB is its own witness for the SHAPE — `Tortoises Healing`, the rank below, states `You being to feel healed by the tortoise.` verbatim, ungrammatical `being` included — and the only word that differs is the animal the spell is named for.'
  },
  {
    spells: ["Slug's Healing"],
    field: 'msgWearsOff',
    from: null,
    to: 'You feel the slug spirit depart.',
    attribution: 'cast',
    evidence:
      'The ABSENT FIELD drift class: the wiki states no wear-off for any of the four Healing rows. Owner log: 14 lines of `You feel the slug spirit depart.` — exactly as many as the landing above, which is what a 24 s buff that always runs its course looks like. Reporter slice 01KZZXVW888E09C088QBRD5HCD carries 9 of them, each 18-45 s after a `You begin casting Slugs Healing VII.`. Same DB witness for the shape: `Tortoises Healing` states `You feel the tortoise spirit depart.`'
  },
  {
    spells: ["Slug's Healing"],
    field: 'msgCastOnOther',
    from: 'Someone .',
    to: 'Someone is healed by the spirit of the slug.',
    attribution: 'cast',
    evidence:
      'Owner log: 27 lines of `<T> is healed by the spirit of the slug.` (23 on player names, 4 on `an abhorrent`), 0 of the wiki stub. The subject is written `Someone` because that is the token `castOnOtherSuffix` strips. The tail is MINTED — see the header — and the lines classify as `unknown` today, so this adds a match and takes none.'
  },
  {
    spells: ["Snail's Healing"],
    field: 'msgCastOnYou',
    from: 'You .',
    to: 'You begin to feel healed by the snail.',
    attribution: 'cast',
    evidence:
      '`begin` is the client`s own text since 2026-12-14 (spells_us_str.txt id 74066; `being` in every copy up to 2026-12-09), not yet seen in a log. The sentence before that patch: The strongest row of the family, because the owner casts this one himself: 68 of his 69 `You begin casting Snails Healing.` casts are followed within 12 s by `You being to feel healed by the snail.` (64 such lines whole-log, 0 of the wiki stub — the count is below the cast count because one landing can only answer to one cast and two casts inside a tick share theirs).'
  },
  {
    spells: ["Snail's Healing"],
    field: 'msgWearsOff',
    from: null,
    to: 'You feel the snail spirit depart.',
    attribution: 'cast',
    evidence:
      'Owner log: 63 lines of `You feel the snail spirit depart.`, and all 69 of his `You begin casting Snails Healing.` casts have one within 120 s. 0 of anything else; the wiki states no wear-off for the row.'
  },
  {
    spells: ["Snail's Healing"],
    field: 'msgCastOnOther',
    from: 'Someone .',
    to: 'Someone is healed by the spirit of the snail.',
    attribution: 'cast',
    evidence:
      'Owner log: 8 lines of `<T> is healed by the spirit of the snail.`, 0 of the wiki stub. Same minted-tail argument as the slug row above, and the same sibling shape.'
  },
  {
    spells: ["Tortoise's Healing"],
    field: 'msgCastOnYou',
    from: 'You being to feel healed by the tortoise.',
    to: 'You begin to feel healed by the tortoise.',
    attribution: 'cast',
    evidence:
      'The client`s own text since 2026-12-14 (spells_us_str.txt id 74069; `being` in every copy up to 2026-12-09), not yet seen in a log. The wiki has the sentence from before that patch, and so does the owner`s log: 7 lines in November 2026, none later.'
  },
  {
    spells: ["Sloth's Healing"],
    field: 'msgCastOnYou',
    from: 'You .',
    to: 'You begin to feel healed by the sloth.',
    attribution: 'sole',
    evidence:
      'Fork issue #66: a shaman whose Sloth`s Healing never shows in the buff list while Slug`s Healing does. The words are the client`s (spells_us_str.txt id 74068, 2026-12-14 on); no log here has the line. No other spell of the client or the DB mentions being healed by a sloth.'
  },
  {
    spells: ["Sloth's Healing"],
    field: 'msgWearsOff',
    from: null,
    to: 'You feel the sloth spirit depart.',
    attribution: 'sole',
    evidence: 'Fork issue #66, the client`s words as above (id 74068). No log here has the line.'
  },
  {
    spells: ["Sloth's Healing"],
    field: 'msgCastOnOther',
    from: 'Someone .',
    to: 'Someone is healed by the spirit of the sloth.',
    attribution: 'sole',
    evidence:
      'Fork issue #66, the client`s words as above (id 74068). No log here has the line. Same minted-tail argument as the slug row.'
  }
]
