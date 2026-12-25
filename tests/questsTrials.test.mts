// questsTrials — the "Trials of Cabilis" tag (shared/quests/questTrials.ts; Malkil 2026-12-18): the curated list, the
// browse chip and row label, and the "Currently Unknown" end of a trial whose last steps the wiki does not give.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EMPTY_QUEST_FILTERS, browseQuests, questClassSet, questFiltersActive, sanitizeQuestFilters } from '../src/shared/quests/questBrowse'
import { CABILIS_TRIALS, cabilisTrialOf, cabilisTrialUnknown, isCabilisTrial, withCabilisTrialSteps } from '../src/shared/quests/questTrials'
import { loadQuestPack } from '../src/shared/quests/questPackCodec'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { questDone, questStepCount } from '../src/shared/quests/questGraphView'
import { questNextInChain, questsBefore } from '../src/shared/quests/questNextChain'
import type { QuestDetailIndex } from '../src/shared/quests/types'
import { nodeTickKeys } from '../src/shared/quests/questProgressStore'
import { questNodeLog } from '../src/shared/quests/questNodeLog'
import { EMPTY_QUEST_EVIDENCE, type QuestEvidence } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import type { QuestDetail, QuestStep } from '../src/shared/quests/types'

const step = (order: number, receives?: string[]): QuestStep => ({ id: `s${String(order)}`, order, kind: 'give', text: `step ${String(order)}`, ...(receives ? { receives } : {}) })
const rewards = (...names: string[]): QuestEntry['rewards'] => names.map((name) => ({ name }))

test('the six trials, one per class, each keyed by its wiki page', () => {
  assert.deepEqual(
    CABILIS_TRIALS.map((t) => [t.cls, t.reward]),
    [
      ['WAR', 'Pride of the Legion'],
      ['SHD', 'Greenmist'],
      ['MNK', 'Whistling Fists'],
      ['SHM', 'Skyiron Cudgel of the Ancients'],
      ['NEC', 'Demi Lich Skullcap'],
      ['BST', 'Claw of the Spiritual Elder']
    ]
  )
  assert.equal(cabilisTrialOf('Monk Shackle Quests')?.reward, 'Whistling Fists')
  assert.equal(isCabilisTrial({ page: 'Monk Epic Quest' }), false)
  // the Monk trial goes on in a quest of its own (wiki, 2026-12-24): tagged, and no seventh trial
  assert.equal(isCabilisTrial({ page: 'Whistling Fists Quest' }), true)
  assert.equal(cabilisTrialOf('Whistling Fists Quest'), undefined)
})

test('every trial page, and the quest a trial goes on in, is in the quest catalog, for its class', () => {
  const data = JSON.parse(readFileSync('src/renderer/src/data/eqlegends/quests.json', 'utf8')) as { quests: QuestEntry[] }
  for (const t of CABILIS_TRIALS) {
    for (const page of [t.page, ...(t.goesOnIn === undefined ? [] : [t.goesOnIn])]) {
      const q = data.quests.find((x) => x.page === page)
      assert.ok(q, `${page} is in quests.json`)
      assert.deepEqual([...(questClassSet(q.classes) ?? [])], [t.cls], `${page} is for ${t.cls}`)
    }
  }
})

test('the Trials of Cabilis chip keeps only the trials, and each trial row wears the tag', () => {
  const qs: QuestEntry[] = [
    { name: 'Warrior Pike Quests', page: 'Warrior Pike Quests', classes: ['Warrior'] },
    { name: 'Monk Epic Quest', page: 'Monk Epic Quest', eraTag: 'Epics', classes: ['Monk'] },
    { name: 'Bone Chips', page: 'Bone Chips' }
  ]
  const ctx = { details: {}, pins: [], myClasses: [], outOfEra: () => false }
  const all = browseQuests(qs, EMPTY_QUEST_FILTERS, ctx).rows
  assert.deepEqual(all.filter((r) => r.trial === true).map((r) => r.quest.page), ['Warrior Pike Quests'])
  assert.equal(all.find((r) => r.quest.page === 'Monk Epic Quest')?.epic, true)
  const trials = browseQuests(qs, { ...EMPTY_QUEST_FILTERS, trials: true }, ctx).rows
  assert.deepEqual(trials.map((r) => r.quest.page), ['Warrior Pike Quests'])
  // Stored, sanitized and counted like the other chips; an older store without the key reads as off.
  assert.equal(sanitizeQuestFilters({ trials: true }).trials, true)
  assert.equal(sanitizeQuestFilters({}).trials, false)
  assert.equal(questFiltersActive({ ...EMPTY_QUEST_FILTERS, trials: true }), true)
})

test('Currently Unknown: the page lists the reward but no step yields it, from the last tier a step yields', () => {
  // Warrior Pike Quests: steps reach Legionnaire's Mancatcher (#5); #6 to #8 are listed with no steps.
  const q = { page: 'Warrior Pike Quests', rewards: rewards("Partisan's Pike", 'Militia Pike', "Legionnaire's Mancatcher", "Champion's Mancatcher", 'Warlord Mancatcher', 'Pride of the Legion') }
  const detail: Pick<QuestDetail, 'steps'> = { steps: [step(0, ["Partisan's Pike"]), step(1, ['Militia Pike']), step(2, ["Legionnaire's Mancatcher"]), step(3)] }
  const u = cabilisTrialUnknown(q, detail)
  assert.deepEqual(u?.rewards, ["Champion's Mancatcher", 'Warlord Mancatcher', 'Pride of the Legion'])
  assert.match(u?.text ?? '', /Champion's Mancatcher, Warlord Mancatcher and Pride of the Legion/)
})

test('Currently Unknown: the page does not list the reward at all, so only the reward is unknown', () => {
  // Shaman Skull Quests: the page ends at Iron Cudgel of the Channeler, whose last step names no receipt; the
  // Channeler is not called unknown (its steps are there), only the Skyiron Cudgel the page never names.
  const q = { page: 'Shaman Skull Quests', rewards: rewards('Iron Cudgel of the Petitioner', 'Iron Cudgel of the Prophet', 'Iron Cudgel of the Channeler') }
  const u = cabilisTrialUnknown(q, { steps: [step(0, ['Iron Cudgel of the Prophet']), step(1)] })
  assert.deepEqual(u?.rewards, ['Skyiron Cudgel of the Ancients'])
  assert.equal(u?.text, "Currently Unknown: the wiki doesn't list the steps to Skyiron Cudgel of the Ancients yet. If you know them, add them to the wiki.")
})

test('no Currently Unknown once a step yields the reward (the wiki filled it in), nor on a quest that is no trial', () => {
  const q = { page: 'Necromancer Skullcap Quests', rewards: rewards('Necromancer Skullcap', 'Demi Lich Skullcap') }
  assert.equal(cabilisTrialUnknown(q, { steps: [step(0, ['necromancer skullcap']), step(1, ['Demi Lich Skullcap'])] }), undefined)
  assert.equal(cabilisTrialUnknown({ page: 'Bone Chips', rewards: [] }, { steps: [] }), undefined)
  // The page links the reward outside its reward list and no step yields it: the steps may be there, unread, so no
  // "the wiki does not give" (Claw of the Spiritual Elder Quest's rule reading, 4 of 45 steps, before its review).
  assert.equal(cabilisTrialUnknown({ page: 'Claw of the Spiritual Elder Quest', requiredItems: ['Claw of the Spiritual Elder'] }, { steps: [step(0)] }), undefined)
  // A trial with no detail at all still says what is unknown.
  assert.deepEqual(cabilisTrialUnknown({ page: 'Monk Shackle Quests' }, undefined)?.rewards, ['Whistling Fists'])
})

test('the Currently Unknown STEP: added after the last step, marked end with the reward; yields nothing; derived, never twice', () => {
  const quests: QuestEntry[] = [
    { name: 'Monk Shackle Quests', page: 'Monk Shackle Quests', rewards: rewards('Shackle of Steel') },
    { name: "Crusader's Tests", page: "Crusader's Tests", rewards: rewards('Greenmist') },
    { name: 'Bone Chips', page: 'Bone Chips' }
  ]
  const details: QuestDetailIndex = {
    'Monk Shackle Quests': { pageId: 1, steps: [step(0), step(4, ['Shackle of Steel'])] },
    "Crusader's Tests": { pageId: 2, steps: [step(0, ['Greenmist'])] },
    'Bone Chips': { pageId: 3 }
  }
  const out = withCabilisTrialSteps(quests, details)
  const end = out['Monk Shackle Quests'].steps?.at(-1)
  assert.equal(end?.text, "Currently Unknown: the wiki doesn't list the steps to Whistling Fists yet. If you know them, add them to the wiki.")
  assert.deepEqual([end?.order, end?.kind, end?.receives, end?.end], [5, 'other', undefined, { reward: 'Whistling Fists' }])
  assert.equal(out['Monk Shackle Quests'].pageId, 1, 'the rest of the detail kept')
  assert.equal(out["Crusader's Tests"], details["Crusader's Tests"], 'a trial whose steps reach its reward: untouched')
  assert.equal(out['Bone Chips'], details['Bone Chips'])
  assert.equal(details['Monk Shackle Quests'].steps?.length, 2, 'the input is not changed')
  assert.equal(withCabilisTrialSteps(quests, out)['Monk Shackle Quests'].steps?.length, 3, 'run again: no second step')
  assert.equal(withCabilisTrialSteps([quests[1]], { "Crusader's Tests": details["Crusader's Tests"] })["Crusader's Tests"], details["Crusader's Tests"])
})

test("another quest's steps give the reward: no Currently Unknown, and only what no quest gives stays unknown", () => {
  const monk: QuestEntry = { name: 'Monk Shackle Quests', page: 'Monk Shackle Quests', rewards: rewards('Shackle of Steel', 'Shackle of Tynnonium') }
  const fists: QuestEntry = { name: 'Whistling Fists Quest', page: 'Whistling Fists Quest', rewards: rewards('Whistling Fists') }
  const details: QuestDetailIndex = {
    'Monk Shackle Quests': { pageId: 1, steps: [step(0, ['Shackle of Steel']), step(1, ['Shackle of Tynnonium'])] },
    'Whistling Fists Quest': { pageId: 2, steps: [step(0, ['whistling fists'])] }
  }
  const out = withCabilisTrialSteps([monk, fists], details)
  assert.equal(out, details, 'nothing to add: the same details')
  // a quest page the catalog does not list cannot be pointed at
  assert.equal(withCabilisTrialSteps([monk], details)['Monk Shackle Quests'].steps?.length, 3)
  // a page the wiki marks as gone from the game gives nothing
  const gone = { ...details, 'Whistling Fists Quest': { ...details['Whistling Fists Quest'], wikiDeleted: 'not in game' } }
  assert.equal(withCabilisTrialSteps([monk, fists], gone)['Monk Shackle Quests'].steps?.length, 3)
  // the last reward is given elsewhere but one before it is not: that one is still unknown, and the end waits on it
  const war: QuestEntry = { name: 'Warrior Pike Quests', page: 'Warrior Pike Quests', rewards: rewards('Militia Pike', 'Warlord Mancatcher', 'Pride of the Legion') }
  const pride: QuestEntry = { name: 'Pride Quest', page: 'Pride Quest' }
  const end = withCabilisTrialSteps([war, pride], { 'Warrior Pike Quests': { pageId: 3, steps: [step(0, ['Militia Pike'])] }, 'Pride Quest': { pageId: 4, steps: [step(0, ['Pride of the Legion'])] } })['Warrior Pike Quests'].steps?.at(-1)
  assert.equal(end?.text, "Currently Unknown: the wiki doesn't list the steps to Warlord Mancatcher yet. If you know them, add them to the wiki.")
  assert.deepEqual(end?.end, { reward: 'Warlord Mancatcher' })
})

/** The committed quest data as the app loads it, trial steps added. */
function shipped() {
  const rd = (p: string): unknown => JSON.parse(readFileSync(`src/renderer/src/data/eqlegends/${p}`, 'utf8'))
  const quests = (rd('quests.json') as { quests: QuestEntry[] }).quests
  const pack = loadQuestPack({ details: rd('questDetails.json'), items: rd('questItems.json'), npcs: rd('questNpcs.json'), quests })
  const details = withCabilisTrialSteps(quests, pack.details)
  const byPage = new Map(quests.map((q) => [q.page, q]))
  return { quests, pack, details, byPage }
}

test('on the shipped data Whistling Fists Quest names its class and reward, and the Shaman trial calls no cudgel unknown that its page gives', () => {
  const { quests, details, byPage } = shipped()
  // its page's `= Reward =` and "Reward class" are read: the row names the fists, and My classes finds it for a monk
  assert.deepEqual(byPage.get('Whistling Fists Quest')?.rewards, [{ name: 'Whistling Fists' }])
  assert.ok(byPage.get('Whistling Fists Quest')?.requiredItems?.includes('Whistling Fists') === false)
  const mine = (cls: 'MNK' | 'WAR'): string[] => browseQuests(quests, { ...EMPTY_QUEST_FILTERS, mine: true, trials: true }, { details, pins: [], myClasses: [cls], outOfEra: () => false }).rows.map((r) => r.quest.page).sort()
  assert.deepEqual(mine('MNK'), ['Monk Shackle Quests', 'Whistling Fists Quest'])
  assert.deepEqual(mine('WAR'), ['Warrior Pike Quests'])
  // Skull Quest No. 5 gives the Channeler: only what the page gives no steps for is called unknown
  assert.deepEqual(details['Shaman Skull Quests']?.steps?.find((s) => s.end !== undefined)?.text, "Currently Unknown: the wiki doesn't list the steps to Iron Cudgel of the Hierophant, SkyIron Cudgel of the Arisen and Skyiron Cudgel of the Ancients yet. If you know them, add them to the wiki.")
})

test('on the shipped data no trial calls a reward unknown that some quest gives, and it leads to the quest that gives it', () => {
  const { quests, pack, details, byPage } = shipped()
  const givers = (reward: string): string[] => quests.filter((q) => (pack.details[q.page]?.steps ?? []).some((s) => s.receives?.some((r) => r.toLowerCase() === reward.toLowerCase()))).map((q) => q.page)
  const graphOf = (page: string) => buildQuestGraph({ quests: [byPage.get(page) as QuestEntry], catalog: (p) => byPage.get(p), details, items: pack.items, npcs: pack.npcs, options: { countKey: questCountKey } })
  for (const t of CABILIS_TRIALS) {
    const end = details[t.page]?.steps?.find((s) => s.end !== undefined)
    const elsewhere = givers(t.reward).filter((p) => p !== t.page)
    // the rewards the sentence names ("... the steps to A, B and C yet.")
    const unknown = /the steps to (.+) yet\./.exec(end?.text ?? '')?.[1].split(/, | and /) ?? []
    assert.equal(unknown.length > 0, end !== undefined, `${t.page}: an end step names what is unknown`)
    for (const r of unknown) assert.deepEqual(givers(r), [], `${t.page} calls ${r} unknown`)
    if (elsewhere.length === 0) continue
    // the box beside the last step in the graph, and "Next in chain" under the list, are both these links
    const g = graphOf(t.page)
    const next = questNextInChain({ sources: [byPage.get(t.page) as QuestEntry], roots: g.questRoots, finals: g.questFinals, before: questsBefore(g), items: pack.items, quests, details, byPage, skip: new Set(), outOfEra: () => false })
    for (const p of elsewhere) {
      assert.ok(next.some((l) => l.page === p), `${t.page} leads to ${p}`)
      assert.ok(isCabilisTrial({ page: p }), `${p} wears the trial's tag`)
    }
  }
  assert.deepEqual(givers('Whistling Fists'), ['Whistling Fists Quest'])
  // the quest it goes on in takes the trial's last shackle, so the trial's box there says so (it read "Quest for Whistling Fists")
  assert.equal(graphOf('Whistling Fists Quest').byKey.get('q:Monk Shackle Quests')?.lines[0], 'Quest for Shackle of Tynnonium')
})

test("on the shipped data the Currently Unknown step is each open trial's last box, and the trial is not done", () => {
  const rd = (p: string): unknown => JSON.parse(readFileSync(`src/renderer/src/data/eqlegends/${p}`, 'utf8'))
  const quests = (rd('quests.json') as { quests: QuestEntry[] }).quests
  const pack = loadQuestPack({ details: rd('questDetails.json'), items: rd('questItems.json'), npcs: rd('questNpcs.json'), quests })
  const details = withCabilisTrialSteps(quests, pack.details)
  const byPage = new Map(quests.map((q) => [q.page, q]))
  for (const t of CABILIS_TRIALS) {
    const q = byPage.get(t.page)
    assert.ok(q)
    const end = details[t.page]?.steps?.find((st) => st.end !== undefined)
    const g = buildQuestGraph({ quests: [q], catalog: (p) => byPage.get(p), details, items: pack.items, npcs: pack.npcs, options: { countKey: questCountKey } })
    const root = g.byKey.get(g.questRoots[t.page])
    if (end === undefined) {
      assert.ok(!(root?.text ?? '').startsWith('Currently Unknown'), `${t.page}: no unknown step`)
      continue
    }
    // one root, the unknown step, which every other box comes before
    assert.deepEqual(g.questRootKeys[t.page]?.length, 1, `${t.page}: one end`)
    assert.ok(root?.text?.startsWith('Currently Unknown'), `${t.page}: the last box is the unknown step, not ${String(root?.text)}`)
    assert.deepEqual(root?.rewards, [t.reward])
    // everything else ticked by hand: still not done while the unknown box is open
    const ticks = Object.fromEntries(g.nodes.filter((n) => n.key !== root?.key).flatMap((n) => nodeTickKeys(n)).map((k) => [k, true]))
    const ticked = buildQuestGraph({ quests: [q], catalog: (p) => byPage.get(p), details, items: pack.items, npcs: pack.npcs, progress: { ticks, plan: [t.page], pins: [] }, options: { countKey: questCountKey } })
    assert.equal(questDone(ticked, t.page), false, `${t.page}: open while the unknown box is`)
    assert.ok(questStepCount(ticked).total > 1)
  }
})

// Shaman Skull Quests on the shipped data: its end step closes only on the log's RECEIPT of its last cudgel after the
// quest's last Start over, never on holding it (owner 2026-12-18: "possession doesn't mean ... complete always").
function shamanEnd(evidence: Partial<QuestEvidence>, since?: number): { state: string; why?: string; lines: readonly string[]; log: string } {
  const rd = (p: string): unknown => JSON.parse(readFileSync(`src/renderer/src/data/eqlegends/${p}`, 'utf8'))
  const quests = (rd('quests.json') as { quests: QuestEntry[] }).quests
  const pack = loadQuestPack({ details: rd('questDetails.json'), items: rd('questItems.json'), npcs: rd('questNpcs.json'), quests })
  const details = withCabilisTrialSteps(quests, pack.details)
  const byPage = new Map(quests.map((q) => [q.page, q]))
  const page = 'Shaman Skull Quests'
  const q = byPage.get(page)
  assert.ok(q)
  const progress = { ticks: {}, plan: [page], pins: [], ...(since === undefined ? {} : { since: { [page]: since } }) }
  const g = buildQuestGraph({ quests: [q], catalog: (p) => byPage.get(p), details, items: pack.items, npcs: pack.npcs, progress, evidence: { ...EMPTY_QUEST_EVIDENCE, ...evidence }, options: { countKey: questCountKey } })
  const root = g.byKey.get(g.questRoots[page])
  assert.ok(root)
  return { state: root.state, ...(root.why === undefined ? {} : { why: root.why }), lines: root.lines, log: questNodeLog(root, undefined).text }
}

const key = (name: string): string => questCountKey(name)

test('the end step: holding the reward closes nothing; its box reads "Step missing from wiki" over the reward', () => {
  const held = shamanEnd({ held: { [key('Skyiron Cudgel of the Ancients')]: 1 }, heldFrom: { [key('Skyiron Cudgel of the Ancients')]: 'inventory' } })
  assert.notEqual(held.state, 'done')
  assert.notEqual(held.state, 'held')
  assert.equal(held.lines[0], 'Step missing from wiki')
  assert.equal(held.lines[1], 'Skyiron Cudgel of the Ancients')
  assert.equal(held.log, 'Ticks itself when your log shows you receiving Skyiron Cudgel of the Ancients (holding one is not enough); or tick it yourself')
})

test('the end step: done when the log shows the reward received (looted, given or any arrival) after the last Start over', () => {
  const cudgel = key('Skyiron Cudgel of the Ancients')
  const got = shamanEnd({ arrived: { [cudgel]: 2000 } })
  assert.deepEqual([got.state, got.why], ['done', 'received'])
  assert.equal(got.log, 'Received Skyiron Cudgel of the Ancients (seen in your log)')
  assert.equal(shamanEnd({ looted: { [cudgel]: { ts: 2000 } } }).state, 'done', 'a loot counts as a receipt too')
  // no earlier reward needed in the log any more (owner 2026-12-18: the round 3 wait confused him)
  assert.equal(shamanEnd({ arrived: { [key('Iron Cudgel of the Prophet')]: 3000, [cudgel]: 2000 } }).state, 'done')
  // a Start over after the receipt sets it aside; one after it does not
  assert.notEqual(shamanEnd({ arrived: { [cudgel]: 2000 } }, 2500).state, 'done')
  assert.equal(shamanEnd({ arrived: { [cudgel]: 3000 } }, 2500).state, 'done')
})
