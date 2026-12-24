/**
 * Where every warning of every quest page went (scripts/sources/questCautionLines.ts reads them, questCautionPlace.ts puts
 * them on a step or on the quest). For a wiki delta: read what is LEFT OUT and whether the rest sits on the right step.
 *
 *   npx tsx scripts/quest-warnings.mts              the counts, and every warning shown nowhere
 *   npx tsx scripts/quest-warnings.mts --all        every warning, with its page and line
 *   npx tsx scripts/quest-warnings.mts --page=15208 one page
 *
 * Reads the committed pack and the wiki cache; writes nothing, asks the wiki nothing.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import type { QuestDetail } from '../src/shared/quests/types'
import { isMain } from './sources/isMain'
import { pageCautions, pageRows, type PageCaution } from './sources/questCautionLines'
import { saysAlready, warned } from './sources/questCautionPlace'
import { questWikitext } from './sources/questPackInputs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DATA = 'src/renderer/src/data/eqlegends'

type Where = 'step' | 'quest' | 'said' | 'left out'

/** Where the pack shows a warning: a step's danger, the quest's own, another text of the quest (a note, a say line's), or nowhere. */
function whereShown(d: QuestDetail, c: PageCaution): [Where, string] {
  const steps = d.steps ?? []
  const all = (says: (sentence: string) => boolean): boolean => c.flagged.every(says)
  const at = steps.findIndex((s) => s.warn?.includes(c.text) === true || all((x) => warned(s.warn, x)))
  if (at >= 0) return ['step', `step ${String(at + 1)}: ${steps[at].text.slice(0, 70)}`]
  if ((d.warns ?? []).some((w) => all((x) => warned(w, x)))) return ['quest', 'over the steps']
  const lines = (d.sayLines ?? []).flatMap((l) => [...(l.warn ?? []), ...(l.giveWarn ?? [])])
  const texts = [...lines, ...steps.flatMap((s) => [s.note, s.text, s.warn])]
  const said = all((x) => texts.some((t) => saysAlready(t, x) || warned(t, x)))
  return said ? ['said', 'a say line, a note or a step says it'] : ['left out', '']
}

function main(): void {
  const all = process.argv.includes('--all')
  const only = process.argv.find((a) => a.startsWith('--page='))?.slice('--page='.length)
  const read = (file: string): unknown => JSON.parse(readFileSync(join(ROOT, DATA, file), 'utf8'))
  const { quests } = read('quests.json') as { quests: QuestPackFiles['quests'] }
  const pack = hydrateQuestPack({ details: read('questDetails.json') as never, items: read('questItems.json') as never, npcs: read('questNpcs.json') as never, quests })
  const counts: Record<Where, number> = { step: 0, quest: 0, said: 0, 'left out': 0 }
  for (const [page, d] of Object.entries(pack.details)) {
    if (d.pageId === undefined || (only !== undefined && String(d.pageId) !== only)) continue
    const rows = pageRows(questWikitext(ROOT, d.pageId) ?? '')
    for (const c of pageCautions(rows)) {
      const [where, place] = whereShown(d, c)
      counts[where]++
      if (all || only !== undefined || where === 'left out') console.log(`${page} (${String(d.pageId)}:${String(rows[c.row].line + 1)}) ${where}${place === '' ? '' : `, ${place}`}\n    ${c.text}`)
    }
  }
  console.log(counts)
}

if (isMain(import.meta.url)) main()
