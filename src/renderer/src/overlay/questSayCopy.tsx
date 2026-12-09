// questSayCopy — the quest overlay's `/say` copy (owner, 2026-12-08, on 'Talk to Brother Balatin (say "I follow the
// brotherhood of the Lost Circle.")': "give me a copy command for the text to say"). A row whose step has words to say
// ends in a small `/say` chip per say line; a click puts `/say <the words>` on the clipboard (shared/quests/questSay.ts,
// the one builder; main's clipboard, `eqOverlay.writeClipboard`, as the waypoint copy does) and leaves the green note at
// the foot (CopyNote.tsx) naming whom to target first, since /say reaches only the targeted NPC. The chip itself reads
// "copied" for a moment.
//
// Like the waypoint button: drawn only while the overlay takes clicks (a locked overlay is click-through, so no dead
// button), its click stops at the chip (never ticks the row), no `title` (the overlay tooltip rule; the aria-label names
// it, the row's hover card shows the whole command). MUI-free, like every file in this bundle.

import { type JSX, useEffect, useRef, useState } from 'react'
import type { QuestOverlayRow } from '../../../shared/quests/questOverlay'
import { questSayCommand, questSayTip } from '../../../shared/quests/questSay'
import { COPY_NOTE_MS } from './CopyNote'

/** The note after a say copy: what went on the clipboard, then whom to target. */
export function questSayNote(ok: boolean, command: string, npc: string | undefined): string {
  return ok ? `Copied ${command}${/[.!?]$/.test(command) ? '' : '.'} ${questSayTip(npc)}.` : `The clipboard refused: ${command}`
}

export interface QuestSayCopyState {
  note: string | null
  /** `<row key>|<line index>` of the chip copied last, while its note lasts */
  copied: string | null
  copy: (row: QuestOverlayRow, i: number) => void
}

/** The copy click and the note it leaves for COPY_NOTE_MS. */
export function useQuestSayCopy(): QuestSayCopyState {
  const [shown, setShown] = useState<{ note: string; copied: string | null } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current)
    },
    []
  )
  const copy = (row: QuestOverlayRow, i: number): void => {
    const say = row.says?.[i]
    if (say === undefined) return
    const command = questSayCommand(say)
    void window.eqOverlay.writeClipboard(command).then((ok) => {
      setShown({ note: questSayNote(ok, command, row.sayTo), copied: ok ? `${row.key}|${String(i)}` : null })
      if (timer.current !== null) clearTimeout(timer.current)
      timer.current = setTimeout(() => setShown(null), COPY_NOTE_MS)
    })
  }
  return { note: shown?.note ?? null, copied: shown?.copied ?? null, copy }
}

const CHIP: React.CSSProperties = {
  flexShrink: 0,
  alignSelf: 'center',
  height: 16,
  padding: '0 4px',
  borderRadius: 3,
  border: '1px solid rgba(255,255,255,0.22)',
  background: 'transparent',
  color: 'rgba(255,255,255,0.7)',
  fontFamily: 'Consolas, "Cascadia Mono", monospace',
  fontSize: 9.5,
  lineHeight: '14px',
  cursor: 'pointer',
  whiteSpace: 'nowrap'
}
const DONE = '#7fd18b'

/** The row's `/say` chips, one per say line; none on a locked overlay or a step with nothing to say. */
export function QuestSayButtons({ row, interactive, say }: { row: QuestOverlayRow; interactive: boolean; say: Pick<QuestSayCopyState, 'copied' | 'copy'> | undefined }): JSX.Element | null {
  const lines = row.says ?? []
  if (!interactive || say === undefined || lines.length === 0) return null
  const several = lines.length > 1
  return (
    <span data-testid="quest-overlay-say" data-key={row.key} style={{ display: 'inline-flex', gap: 2, flexShrink: 0 }}>
      {lines.map((line, i) => {
        const done = say.copied === `${row.key}|${String(i)}`
        const label = several ? `/say ${String(i + 1)}` : '/say'
        return (
          <button
            key={`${String(i)}:${line}`}
            type="button"
            data-act="say"
            aria-label={`Copy ${questSayCommand(line)}. ${questSayTip(row.sayTo)}`}
            onClick={(e) => {
              e.stopPropagation()
              say.copy(row, i)
            }}
            style={done ? { ...CHIP, color: DONE, borderColor: DONE } : CHIP}
          >
            {done ? 'copied' : label}
          </button>
        )
      })}
    </span>
  )
}
