// chat/useChatJump.tsx - the Chat tab's search and filters, and the jump from a hit to the talk around it (issue #48:
// "jump to a point in time to get context around a search hit"). A click on a row's time puts the filters away, sorts by
// time and has the table scroll to that message and light it; "Back to the search" puts the same filters back, so a
// player can look at one hit after another.

import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react'
import { Button } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import type { ColumnSortState } from '../../lib/useTableSort'
import { useFilterState } from '../../lib/useViewHistory'
import { readMentionKinds, type MentionKind } from '@shared/chatMentions'

const NO_HIDDEN: string[] = []
const NO_KINDS: MentionKind[] = []

interface FilterValues {
  query: string
  hidden: string[]
  who: string
  hideMine: boolean
  quick: MentionKind[]
}

const NONE: FilterValues = { query: '', hidden: NO_HIDDEN, who: '', hideMine: false, quick: NO_KINDS }

const isNone = (f: FilterValues): boolean => f.query === '' && f.who === '' && !f.hideMine && f.hidden.length === 0 && f.quick.length === 0

export interface ChatFilters extends FilterValues {
  setQuery: (v: string) => void
  setHidden: (v: string[]) => void
  setWho: (v: string) => void
  setHideMine: (v: boolean) => void
  setQuick: (v: MentionKind[]) => void
  setAll: (v: FilterValues) => void
}

/** View filters, so Clear filters and Back work as everywhere. */
export function useChatFilters(): ChatFilters {
  const [query, setQuery] = useFilterState('chat', 'q', '')
  const [hidden, setHidden] = useFilterState<string[]>('chat', 'hidden', NO_HIDDEN)
  const [who, setWho] = useFilterState('chat', 'who', '')
  const [hideMine, setHideMine] = useFilterState('chat', 'mine', false)
  const [quickRaw, setQuick] = useFilterState<MentionKind[]>('chat', 'quick', NO_KINDS)
  const quick = useMemo(() => readMentionKinds(quickRaw), [quickRaw])
  const setAll = (v: FilterValues): void => {
    setQuery(v.query)
    setHidden(v.hidden)
    setWho(v.who)
    setHideMine(v.hideMine)
    setQuick(v.quick)
  }
  return { query, hidden, who, hideMine, quick, setQuery, setHidden, setWho, setHideMine, setQuick, setAll }
}

export interface ChatJump {
  /** a row's time was clicked; undefined while no filter is on (the talk around it is already there) */
  onJump: ((id: number) => void) | undefined
  /** put the filters of the last jump back; undefined when there are none, or new ones were set since */
  back: (() => void) | undefined
}

export function useChatJump(f: ChatFilters, sort: Pick<ColumnSortState<'t'>, 'onSort'> & { sort: { key: string } | null }, onLocate: (id: number) => void): ChatJump {
  const [left, setLeft] = useState<{ was: FilterValues; id: number } | null>(null)
  const none = isNone(f)
  const go = (id: number): void => {
    setLeft({ was: { query: f.query, hidden: f.hidden, who: f.who, hideMine: f.hideMine, quick: f.quick }, id })
    f.setAll(NONE)
    if (sort.sort?.key !== 't') sort.onSort('t')
    onLocate(id)
  }
  // one identity for the table's memoised rows, so typing in the search does not draw every row again
  const latest = useRef(go)
  useEffect(() => {
    latest.current = go
  })
  const onJump = useCallback((id: number) => latest.current(id), [])
  const back = (): void => {
    if (left === null) return
    f.setAll(left.was)
    setLeft(null)
    onLocate(left.id)
  }
  return { onJump: none ? undefined : onJump, back: none && left !== null ? back : undefined }
}

export function JumpBack({ jump }: { jump: ChatJump }): JSX.Element | null {
  if (jump.back === undefined) return null
  return (
    <Button size="small" variant="contained" startIcon={<ArrowBackIcon />} onClick={jump.back} data-testid="chat-jump-back">
      Back to the search
    </Button>
  )
}
