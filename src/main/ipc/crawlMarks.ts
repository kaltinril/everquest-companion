// IPC: the Dungeon Crawl 100% marks the devs gather (shared/crawlMark.ts; owner, 2026-12-08: "we
// will be gathering data for you"). One small file, `<userData>/crawl-marks.json`
// `{ v: 1, marks }`, newest first, capped; written whole by the durable temp+rename write the
// app's other small files use. The renderer supplies the mark, so it is checked here
// (`asCrawlMark`) before it is kept. A missing file is an empty history; one that is there but will
// not read is left alone, and the mark is refused until it reads (keepAside.ts).

import { app, ipcMain } from 'electron'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { IPC } from '../../shared/ipc'
import { asCrawlMark, asCrawlMarks, withCrawlMark, type CrawlMark } from '../../shared/crawlMark'
import { logWarn } from '../errorLog'
import { isMissingFile, keepAside } from '../keepAside'
import { writeFileDurableAsync } from '../telemetry/durableWrite'

const FILE = 'crawl-marks.json'

const filePath = (): string => join(app.getPath('userData'), FILE)

/** The history on disk. Throws when the file is there but its marks could not be read or moved aside. */
async function readMarks(): Promise<CrawlMark[]> {
  let raw: string
  try {
    raw = await readFile(filePath(), 'utf8')
  } catch (err) {
    if (isMissingFile(err)) return []
    logWarn(`[crawl marks] ${FILE} could not be read; it is left as it is`, err)
    throw err
  }
  try {
    return asCrawlMarks(JSON.parse(raw))
  } catch (err) {
    logWarn(`[crawl marks] ${FILE} did not parse; it is kept aside`, err)
    if (keepAside(filePath())) return []
    throw err
  }
}

let chain: Promise<unknown> = Promise.resolve()
/** One read-modify-write at a time. */
function serial<T>(job: () => Promise<T>): Promise<T> {
  const next = chain.then(job, job)
  chain = next.catch(() => undefined)
  return next
}

/** Keep one mark (its run's older copy replaced); resolves to the history after. */
async function putMark(value: unknown): Promise<CrawlMark[]> {
  const mark = asCrawlMark(value)
  const marks = await readMarks()
  if (mark === null) return marks
  const next = withCrawlMark(marks, mark)
  await writeFileDurableAsync(app.getPath('userData'), filePath(), JSON.stringify({ v: 1, marks: next }))
  return next
}

export function registerCrawlMarksIpc(): void {
  ipcMain.handle(IPC.crawlMarksGet, () => serial(readMarks))
  ipcMain.handle(IPC.crawlMarksPut, (_e, value: unknown) => serial(() => putMark(value)))
}
