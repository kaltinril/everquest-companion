// chat/ChatTable.tsx — the Chat tab's message table: Time, Channel, Who, Message, every column sortable (the
// shared header rule, `SortHeadCell` + `useColumnSort`), windowed so a General channel's tens of thousands of lines
// scroll without mounting them (`useWindowedRows`; the rows are one line high, so a long message ends in "…" and
// its whole text is the cell's hover). A name is a button: it filters the table to that player. Sorted by time, a
// band row "— 45 min gap —" sits between two rows further apart than the gap setting (shared/chatGroups.ts).
//
// THE TEXT IS OTHER PLAYERS' WORDS. It is drawn as React text nodes only (the search highlight is pieces of
// text, `highlightParts`; an item link a span around the message's own characters), never as markup, and the hover
// is the browser's own plain-text title.

import { createContext, memo, useContext, useEffect, useMemo, useRef, useState, type JSX } from 'react'
import { Box, Button, Link, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { chatKey, chatKeyLabel, highlightParts, type ChatRow } from '@shared/chat'
import { maskProfanity } from '@shared/chatNoise'
import { cheapSpans, markedPieces, type MarkPiece } from '@shared/chatMentions'
import { SortHeadCell } from '../../lib/SortHeadCell'
import type { ColumnSortState } from '../../lib/useTableSort'
import { useWindowedRows } from '../../lib/useWindowedRows'
import { formatDateTime, formatShortStamp, formatTime, localDayKey } from '../../lib/formatDate'
import { centerRowScrollTop, chatItemIndex, chatTableItems, gapLabel, minutesMs } from '@shared/chatGroups'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import { useChatItemSpans } from './useChatItemSpans'
import { useChatMentionSpans } from './useChatMentions'
import { ChatMentionContext } from './chatMentionContext'
import { useChannelColor } from './useChatColors'
import type { ChatCol } from './chatSort'
import { ChatPeopleContext, TableMarker } from './ChatPeople'

const ROW_HEIGHT = 30
// Never narrower than its three fixed columns plus a readable Message column (the visual review, 2026-12-12: squeezed to
// 340 px the Message column was gone); a narrower page scrolls the table sideways instead.
const FIXED_TABLE = { tableLayout: 'fixed', minWidth: 660 } as const
const FIXED_ROW = {
  height: ROW_HEIGHT,
  '& td': {
    py: 0,
    height: ROW_HEIGHT,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  }
} as const

/** The search hits of one piece of text, as text pieces (a hit is a <mark>). */
function Highlighted({ text, q }: { text: string; q: string }): JSX.Element {
  return (
    <>
      {highlightParts(text, q).map((p, i) =>
        p.hit ? (
          <Box
            key={i}
            component="mark"
            sx={{
              bgcolor: 'rgba(217, 178, 95, 0.45)',
              color: 'inherit',
              borderRadius: 0.5,
              px: 0.125
            }}
          >
            {p.text}
          </Box>
        ) : (
          p.text
        )
      )}
    </>
  )
}

const LINK_SX = {
  textDecoration: 'underline dotted',
  textUnderlineOffset: 2,
  '&:hover': { textDecoration: 'underline' }
} as const

/** A quick filter's match in a message (owner, 2026-12-06: the quick filters' words, subtly marked while on). */
const MENTION_SX = { bgcolor: 'rgba(120, 170, 255, 0.2)', borderRadius: 0.5, px: 0.125 } as const

/** One marked piece: an item link (hover card, click opens its window), or a quick filter's match. */
function Marked({ piece, text, q, markItems }: { piece: MarkPiece; text: string; q: string; markItems: boolean }): JSX.Element {
  const openItem = useContext(ChatItemOpen)
  const inner = <Highlighted text={text} q={q} />
  if (piece.kind !== 'link') {
    return (
      <Box component="span" data-testid="chat-mention" data-kind={piece.kind} sx={MENTION_SX}>
        {inner}
      </Box>
    )
  }
  return (
    <KnownItemTooltip name={piece.name} clickThrough>
      <Box
        component="span"
        data-testid="chat-item-link"
        data-marked={markItems ? 'true' : undefined}
        onClick={openItem === null ? undefined : () => openItem(piece.name)}
        sx={{ ...LINK_SX, ...(markItems ? MENTION_SX : {}), cursor: openItem === null ? 'default' : 'pointer' }}
      >
        {inner}
      </Box>
    </KnownItemTooltip>
  )
}

/**
 * The text, its search hits marked (as text), its profanity masked when the switch is on, every item name in it a
 * link (the usual item hover card; a click opens the item's window: owner, 2026-12-06, T1), and, while a quick
 * filter is on, its matches subtly marked (ChatMentionContext). The item and NPC/zone names come from main for this
 * message only, while it is drawn (useChatItemSpans.ts, useChatMentions.ts). Still text nodes only: a link or a
 * mark is a span around the message's own characters.
 */
export function ChatText({ text, q, clean, mine = false }: { text: string; q: string; clean: boolean; mine?: boolean }): JSX.Element {
  const shown = clean ? maskProfanity(text) : text
  const links = useChatItemSpans(text)
  const { active, you } = useContext(ChatMentionContext)
  const named = useChatMentionSpans(text, active.has('npc') || active.has('zone'))
  const all = markedPieces(links, named, active.size === 0 ? [] : cheapSpans(text, you, mine), active)
  if (all.length === 0) return <Highlighted text={shown} q={q} />
  const out: JSX.Element[] = []
  let at = 0
  for (const s of all) {
    if (s.start > at) out.push(<Highlighted key={`t${String(at)}`} text={shown.slice(at, s.start)} q={q} />)
    out.push(<Marked key={`m${String(s.start)}`} piece={s} text={shown.slice(s.start, s.end)} q={q} markItems={active.has('item')} />)
    at = s.end
  }
  if (at < shown.length) out.push(<Highlighted key={`t${String(at)}`} text={shown.slice(at)} q={q} />)
  return <>{out}</>
}

/** What a click on an item name in a message does: the Chat tab opens the item's window; absent, hover only. */
export const ChatItemOpen = createContext<((item: string) => void) | null>(null)

function PadRow({ height }: { height: number }): JSX.Element | null {
  if (height <= 0) return null
  return (
    <TableRow style={{ height }}>
      <TableCell colSpan={4} sx={{ p: 0, border: 0 }} />
    </TableRow>
  )
}

const BAND_SX = {
  height: ROW_HEIGHT,
  '& td': {
    py: 0,
    height: ROW_HEIGHT,
    textAlign: 'center',
    color: 'primary.main',
    fontWeight: 600,
    letterSpacing: 0.3,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    background: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.035) 0 8px, transparent 8px 16px)',
    borderTop: '1px solid rgba(224, 180, 76, 0.3)',
    borderBottom: '1px solid rgba(224, 180, 76, 0.3)'
  }
} as const

const HM = { hour: '2-digit', minute: '2-digit', hour12: false } as const

/** A click on a Chat panel message: find message `id` in the table. `seq` makes a second click on the same message
 *  locate it again. */
export interface ChatLocate {
  id: number
  seq: number
}

/** How long the located row stays lit. */
const FLASH_MS = 2_400
const FLASH_ROW = {
  ...FIXED_ROW,
  '@keyframes eqcChatLocate': { from: { backgroundColor: 'rgba(224, 180, 76, 0.45)' }, to: { backgroundColor: 'rgba(224, 180, 76, 0.12)' } },
  animation: `eqcChatLocate ${String(FLASH_MS)}ms ease-out forwards`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none', backgroundColor: 'rgba(224, 180, 76, 0.25)' }
} as const

const GAP_RULES_SX = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 1,
  '&::before, &::after': { content: '""', width: 28, borderTop: '1px solid currentColor', opacity: 0.6 }
} as const

/** "— 45 min gap —" between two rows further apart than the gap setting (owner, 2026-12-07, the grouping mockup),
 *  with the two times; the same row height as a message, so the windowing stays fixed-height. */
function GapBand({ gap, from, to }: { gap: number; from: number; to: number }): JSX.Element {
  const sameDay = localDayKey(from) === localDayKey(to)
  const ends = sameDay ? `${formatTime(from, HM)} → ${formatTime(to, HM)}` : `${formatShortStamp(from)} → ${formatShortStamp(to)}`
  return (
    <TableRow data-testid="chat-gap-band" sx={BAND_SX}>
      <TableCell colSpan={4}>
        {/* the mockup's "— 45 min gap —", its dashes drawn as rules (no em dash in copy: copyNoEmDash) */}
        <Box component="span" sx={GAP_RULES_SX}>
          {gapLabel(gap)} gap
        </Box>
        <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400, ml: 1, fontSize: '0.85em' }}>
          {ends}
        </Box>
      </TableCell>
    </TableRow>
  )
}

const WHO_SX = { fontWeight: 600, color: 'text.primary', verticalAlign: 'baseline' } as const

/** A name in the Who cell: a click filters the table to that player, as always; its people marker (icon and colour)
 *  sits before it, and the marker icon or a right-click on the name opens the marker popover (ChatPeople.tsx). */
function WhoName({ name, onWho, testid }: { name: string; onWho: (name: string) => void; testid?: string }): JSX.Element {
  const people = useContext(ChatPeopleContext)
  const m = people?.markerOf(name)
  const color = m === undefined || people === null ? undefined : people.colorOf(m)
  return (
    <>
      <TableMarker name={name} />
      <Link
        component="button"
        underline="hover"
        onClick={() => onWho(name)}
        onContextMenu={(e) => {
          if (people === null || name === 'You') return
          e.preventDefault()
          people.edit(name, e.currentTarget)
        }}
        title={name === 'You' ? `Show only ${name}` : `Show only ${name} · right-click for a people marker`}
        data-testid={testid}
        sx={color === undefined ? WHO_SX : { ...WHO_SX, color }}
      >
        {name}
      </Link>
    </>
  )
}

/** The row's time; while filters hide lines it is a button that shows the chat around this message (issue #48: "jump to
 *  a point in time in chat to get context"). */
function JumpTime({ row, onJump }: { row: ChatRow; onJump: ((id: number) => void) | undefined }): JSX.Element {
  const time = formatDateTime(row.t, {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
  if (onJump === undefined) return <>{time}</>
  return (
    <Link component="button" underline="hover" onClick={() => onJump(row.i)} title={JUMP_TITLE} data-testid="chat-jump" sx={{ verticalAlign: 'baseline', fontVariantNumeric: 'inherit' }}>
      {time}
    </Link>
  )
}

const TIME_CELL_SX = { color: 'text.secondary', fontVariantNumeric: 'tabular-nums' } as const
const JUMP_TITLE = 'Show the chat around this message (puts the search and filters away; a button brings them back)'
/** The time cell while a jump is on offer: its button shows for the row under the pointer, or by the keyboard. Here and
 *  not over the message, whose right end is out of view while a narrow table scrolls sideways. */
const JUMP_CELL_SX = {
  ...TIME_CELL_SX,
  position: 'relative',
  '& .eqc-chat-jump': { position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', py: 0, minWidth: 0, lineHeight: 1.5, opacity: 0 },
  'tr:hover & .eqc-chat-jump, & .eqc-chat-jump:focus-visible': { opacity: 1 }
} as const

/** Discord's Jump on a search hit (issue #48, "similar to discord search"): the same jump as the row's time. */
function JumpButton({ id, onJump }: { id: number; onJump: (id: number) => void }): JSX.Element {
  return (
    <Button className="eqc-chat-jump" size="small" variant="contained" onClick={() => onJump(id)} title={JUMP_TITLE} data-testid="chat-jump-button">
      Jump
    </Button>
  )
}

const ChatTableRow = memo(function ChatTableRow({ row, q, clean, onWho, onJump, lit = false }: { row: ChatRow; q: string; clean: boolean; onWho: (name: string) => void; onJump?: ((id: number) => void) | undefined; lit?: boolean }): JSX.Element {
  const key = chatKey(row)
  const shown = clean ? maskProfanity(row.m) : row.m
  // the game's own colour for the channel (eqclient.ini [TextColors], else stock: useChatColors.ts)
  const channelColor = useChannelColor()
  return (
    <TableRow hover data-testid="chat-row" data-channel={key} data-located={lit ? 'true' : undefined} sx={lit ? FLASH_ROW : FIXED_ROW}>
      <TableCell sx={onJump === undefined ? TIME_CELL_SX : JUMP_CELL_SX}>
        <JumpTime row={row} onJump={onJump} />
        {onJump !== undefined && <JumpButton id={row.i} onJump={onJump} />}
      </TableCell>
      <TableCell sx={{ color: channelColor(key) }}>{chatKeyLabel(key)}</TableCell>
      <TableCell>
        <WhoName name={row.w} onWho={onWho} testid="chat-who" />
        {row.to !== undefined && (
          <>
            {' → '}
            <WhoName name={row.to} onWho={onWho} />
          </>
        )}
      </TableCell>
      <TableCell title={shown} data-testid="chat-message">
        <ChatText text={row.m} q={q} clean={clean} mine={row.w === 'You'} />
      </TableCell>
    </TableRow>
  )
})

export function ChatTable({
  rows,
  sort,
  q,
  clean,
  onWho,
  onJump,
  gapMinutes,
  locate = null
}: {
  rows: readonly ChatRow[]
  sort: ColumnSortState<ChatCol>
  q: string
  clean: boolean
  onWho: (name: string) => void
  /** a time clicked: show the chat around that message; absent while no filter hides anything */
  onJump?: ((id: number) => void) | undefined
  /** the gap setting: rows further apart get a band between them, while sorted by time */
  gapMinutes: number
  /** the Chat panel message to find: scrolled to the middle of the view and lit for a moment, no filter added */
  locate?: ChatLocate | null
}): JSX.Element {
  const scrollRef = useRef<HTMLDivElement>(null)
  // the bands ride the windowing as rows of their own, the same height as a message
  const timeDir = sort.sort?.key === 't' ? sort.sort.dir : null
  const items = useMemo(() => chatTableItems(rows, minutesMs(gapMinutes), timeDir), [rows, gapMinutes, timeDir])
  const win = useWindowedRows({
    count: items.length,
    rowHeight: ROW_HEIGHT,
    scrollRef
  })
  const locateAt = locate === null ? -1 : chatItemIndex(items, locate.id)
  const [lit, setLit] = useState<ChatLocate | null>(null)
  // each click scrolls once: a live line arriving later (or a sort) never pulls the view back. A message the filters
  // leave out is scrolled to as soon as a filter change brings it in (ChatView says it is hidden meanwhile).
  const doneSeq = useRef<number | null>(null)
  useEffect(() => {
    const el = scrollRef.current
    if (locate === null || locateAt < 0 || el === null || doneSeq.current === locate.seq) return
    doneSeq.current = locate.seq
    const head = el.querySelector('thead')?.getBoundingClientRect().height ?? 0
    el.scrollTop = centerRowScrollTop(locateAt, { rowHeight: ROW_HEIGHT, view: el.clientHeight, head, total: items.length })
    // the table itself into the page's view, when the page was scrolled away from it
    el.scrollIntoView({ block: 'nearest' })
    setLit(locate)
  }, [locate, locateAt, items.length])
  useEffect(() => {
    if (lit === null) return
    const t = window.setTimeout(() => setLit(null), FLASH_MS)
    return () => window.clearTimeout(t)
  }, [lit])
  return (
    <Box
      ref={scrollRef}
      data-testid="chat-scroll"
      sx={{
        overflow: 'auto',
        maxHeight: 'calc(100vh - 230px)',
        minHeight: 200,
        border: 1,
        borderColor: 'divider',
        borderRadius: 1,
        overscrollBehavior: 'contain'
      }}
    >
      <Table size="small" stickyHeader sx={FIXED_TABLE} data-testid="chat-table">
        <TableHead>
          <TableRow>
            <SortHeadCell col="t" state={sort} sx={{ width: 150 }} testid="chat-sort-t">
              Time
            </SortHeadCell>
            <SortHeadCell col="c" state={sort} sx={{ width: 110 }} testid="chat-sort-c">
              Channel
            </SortHeadCell>
            <SortHeadCell col="w" state={sort} sx={{ width: 170 }} testid="chat-sort-w">
              Who
            </SortHeadCell>
            <SortHeadCell col="m" state={sort} testid="chat-sort-m">
              Message
            </SortHeadCell>
          </TableRow>
        </TableHead>
        <TableBody>
          <PadRow height={win.topPad} />
          {items.slice(win.start, win.end).map((x) =>
            x.kind === 'gap' ? <GapBand key={x.key} gap={x.gap} from={x.from} to={x.to} /> : x.row.i === lit?.id ? (
              // keyed by the click, so a second click on the same message lights it again
              <ChatTableRow key={`${String(x.row.i)}:${String(lit.seq)}`} row={x.row} q={q} clean={clean} onWho={onWho} onJump={onJump} lit />
            ) : (
              <ChatTableRow key={x.row.i} row={x.row} q={q} clean={clean} onWho={onWho} onJump={onJump} />
            )
          )}
          <PadRow height={win.bottomPad} />
        </TableBody>
      </Table>
      {rows.length === 0 && (
        <Typography variant="body2" data-testid="chat-empty" sx={{ color: 'text.secondary', p: 2 }}>
          No chat matches. Clear filters to see everything.
        </Typography>
      )}
    </Box>
  )
}
