// shared/collections/view.ts — THE COLLECTIONS TAB'S VIEW, derived here so the renderer only draws
// (the no-domain-munging ruling): per chapter its held and total counts and done state; per page
// its items with where they are held, whether the filter shows them, and where each hangs on the
// one layout.

import type { BodySpot, CollectionBook, CollectionCatalogue, CollectionChapter, CollectionItem, CollectionPage } from './catalogue'
import { itemsOfPage, placePage } from './catalogue'
import { hasSpare, heldPlace, type HeldCopy, type HeldPlace } from './held'
import { chapterAchievementName } from './search'
import { loggedAchievements, type AchievementLogRow } from '../achievementLog'
import type { AchievementBook } from '../outputs/achievementBook'
import { achievementKey } from '../outputs/slayer'

export type CollectionFilter = 'all' | 'miss' | 'have' | 'spare'

export interface ItemView {
  item: CollectionItem
  copies: readonly HeldCopy[] | undefined
  place: HeldPlace | null
  /** the highest ` +N` held, 0 for none */
  topTier: number
  /** false when the filter dims it (cases) or hides it (list) */
  shows: boolean
}

export interface PageView {
  page: CollectionPage
  items: ItemView[]
  /** the list look: the items the filter shows */
  shown: ItemView[]
  body: { view: ItemView; spot: BodySpot }[]
  rack: ItemView[]
  held: number
  total: number
}

export interface ChapterView {
  chapter: CollectionChapter
  bookTitle: string
  held: number
  total: number
  /** from the achievements dump or the log (`chapterDoneOf`); undefined when neither says */
  done: boolean | undefined
}

export interface BookView {
  book: CollectionBook
  chapters: ChapterView[]
}

export interface CollectionsSummary {
  books: BookView[]
  chapters: ChapterView[]
  held: number
  total: number
  done: number
}

type Held = ReadonlyMap<number, readonly HeldCopy[]>

export function topTier(copies: readonly HeldCopy[] | undefined): number {
  let top = 0
  for (const c of copies ?? []) top = Math.max(top, c.tier ?? 0)
  return top
}

function shows(filter: CollectionFilter, copies: readonly HeldCopy[] | undefined): boolean {
  if (filter === 'miss') return heldPlace(copies) === null
  if (filter === 'have') return heldPlace(copies) !== null
  if (filter === 'spare') return hasSpare(copies)
  return true
}

function itemView(item: CollectionItem, held: Held, filter: CollectionFilter): ItemView {
  const copies = held.get(item.itemId)
  return { item, copies, place: heldPlace(copies), topTier: topTier(copies), shows: shows(filter, copies) }
}

/**
 * chapterId -> done. The achievements dump's `Collections: <chapter>` row, OR the log's completion of
 * it (the `achievementLog` ledger: `You have completed achievement: Collections: <chapter>` or the
 * client's `You have completed the collection chapter <chapter>.`). A completed achievement never
 * un-completes (shared/achievementLog.ts), so the log only ever turns a chapter done, with or without
 * a dump. Absent when neither says.
 */
export function chapterDoneOf(
  chapters: readonly CollectionChapter[],
  book: AchievementBook | null,
  logged: readonly AchievementLogRow[] | null | undefined
): Map<number, boolean> {
  const dumped = new Map<string, boolean>()
  for (const g of book?.groups ?? []) for (const a of g.achievements) dumped.set(a.name, a.done)
  const done = loggedAchievements(logged)
  const out = new Map<number, boolean>()
  for (const c of chapters) {
    const name = chapterAchievementName(c.title)
    const state = done.has(achievementKey(name)) ? true : dumped.get(name)
    if (state !== undefined) out.set(c.id, state)
  }
  return out
}

export function collectionsSummary(catalogue: CollectionCatalogue, held: Held, chapterDone: ReadonlyMap<number, boolean>): CollectionsSummary {
  const chapterOfPage = new Map(catalogue.pages.map((p) => [p.id, p.chapterId]))
  const counts = new Map<number, { held: number; total: number }>()
  let heldAll = 0
  for (const i of catalogue.items) {
    const c = chapterOfPage.get(i.pageId)
    if (c === undefined) continue
    const n = counts.get(c) ?? { held: 0, total: 0 }
    n.total++
    if (heldPlace(held.get(i.itemId)) !== null) {
      n.held++
      heldAll++
    }
    counts.set(c, n)
  }
  const bookTitle = new Map(catalogue.books.map((b) => [b.id, b.title]))
  const chapters = catalogue.chapters.map((chapter) => ({
    chapter,
    bookTitle: bookTitle.get(chapter.bookId) ?? '',
    held: counts.get(chapter.id)?.held ?? 0,
    total: counts.get(chapter.id)?.total ?? 0,
    done: chapterDone.get(chapter.id)
  }))
  const books = catalogue.books.map((book) => ({ book, chapters: chapters.filter((c) => c.chapter.bookId === book.id) }))
  return { books, chapters, held: heldAll, total: catalogue.items.length, done: chapters.filter((c) => c.done === true).length }
}

export function chapterPages(catalogue: CollectionCatalogue, chapterId: number, held: Held, filter: CollectionFilter): PageView[] {
  return catalogue.pages
    .filter((p) => p.chapterId === chapterId)
    .map((page) => {
      const raw = itemsOfPage(catalogue, page.id)
      const items = raw.map((i) => itemView(i, held, filter))
      const byId = new Map(items.map((v) => [v.item.slotId, v]))
      const placed = placePage(raw)
      const pick = (i: CollectionItem): ItemView => byId.get(i.slotId) ?? itemView(i, held, filter)
      return {
        page,
        items,
        shown: items.filter((v) => v.shows),
        body: placed.body.map((b) => ({ view: pick(b.item), spot: b.spot })),
        rack: placed.rack.map((r) => pick(r.item)),
        held: items.filter((v) => v.place !== null).length,
        total: items.length
      }
    })
}

/** The pages a filter leaves on screen (owner, 2026-12-08): Missing drops a page every item of which
 *  is held, Have it a page none of which is, Spare copy a page with no spare; All keeps every page.
 *  A page's own held/total counts are untouched: they always count the whole page. */
export function visiblePages(pages: readonly PageView[], filter: CollectionFilter): PageView[] {
  return filter === 'all' ? [...pages] : pages.filter((pv) => pv.shown.length > 0)
}
