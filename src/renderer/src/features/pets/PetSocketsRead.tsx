// pets/PetSocketsRead.tsx: "Read my pet's sockets", the guided bag readout (owner, 2026-12-05: "ask
// them to put them in the same bag, and do the output before/after they are in the bag"). The steps,
// what the inventory export would give, and the one action that records it. The match is
// shared/pets/petSockets.ts `readoutFrom`; the record is kept per character (usePetSockets.ts). When no
// bag counts the page says which export and which pet check it read, and why (fork #51: "do steps 1 and
// 2" was all a player who had done them ever saw).

import { useMemo, useState, type JSX, type ReactNode } from 'react'
import { Box, Button, Stack, Typography } from '@mui/material'
import { bagWords, noBagText, readoutFrom, type BagReadout, type PetSocketRecord } from '@shared/pets/petSockets'
import { useCharacterSheet } from '../character/useCharacterSheet'
import { GameCommand } from '../../lib/GameCommand'
import { PetCheck, stamp } from './petsBits'
import type { PetsData } from './usePets'

function Steps(): JSX.Element {
  return (
    <Box component="ol" sx={{ m: 0, pl: 2.5, fontSize: 13, color: 'text.secondary', '& li': { mb: 0.25 } }} data-testid="pets-sockets-steps">
      <li>Take your pet&apos;s items back into one empty bag: take them off the pet in the Pet window.</li>
      <li>Type <GameCommand cmd="/outputfile inventory" /> while they are in the bag. The game answers &quot;Outputfile Complete&quot;.</li>
      <li>Give the items back to the pet: Primary first, then Secondary, then the rest.</li>
      <li>Type <PetCheck />. The app then reads the bag by itself.</li>
    </Box>
  )
}

/** Why nothing can be read yet, in words; null when a bag can be. */
function blocker(d: PetsData, got: boolean): ReactNode {
  if (d.gear === null) return <>No pet gear read yet: summon your pet, then type <PetCheck /> first.</>
  if (d.exports.length === 0) return 'No inventory export yet: do step 2.'
  return got ? null : noBagText(d.gear, d.exports[0].rows, stamp(d.gear.ts))
}

/** What the bag gives, and why it waits for a click when it holds more than the pet's items. */
function givesText(at: number, r: BagReadout): string {
  const all = `The export of ${stamp(at)}: ${bagWords(r.bag ?? '')} holds ${String(r.found.length)} of your pet's ${String(r.found.length + r.missing.length)} items.`
  return r.others > 0 ? `${all} It holds other items too, so press Read the bag.` : all
}

/** Which export and which pet check the page read: what a player checks first when no bag counts. */
function ReadFrom({ d }: { d: PetsData }): JSX.Element | null {
  const { sheet } = useCharacterSheet()
  if (sheet === null || d.gear === null || d.exports.length === 0) return null
  const n = d.gear.items.length
  return (
    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }} data-testid="pets-sockets-read-from">
      {`Export read: ${sheet.path.split(/[\\/]/).pop() ?? ''}, written ${stamp(d.exports[0].at)}. Pet check read: ${stamp(d.gear.ts)}, ${String(n)} ${n === 1 ? 'item' : 'items'}.`}
    </Typography>
  )
}

function ReadNow({ d, onDone }: { d: PetsData; onDone: () => void }): JSX.Element {
  const got = useMemo(() => readoutFrom(d.gear, d.exports), [d.gear, d.exports])
  const why = blocker(d, got !== null)
  const already = got !== null && d.sockets.record?.readAt === got.at
  return (
    <>
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap', mt: 1 }}>
        <Typography variant="body2" color="text.secondary" data-testid="pets-sockets-preview">
          {got === null ? why : givesText(got.at, got.r)}
        </Typography>
        <Button
          size="small"
          variant="contained"
          disabled={got === null}
          data-testid="pets-sockets-read-bag"
          onClick={() => {
            if (got === null) return
            d.sockets.keepReadout(got.r, got.at)
            onDone()
          }}
        >
          {already ? 'Read the bag again' : 'Read the bag'}
        </Button>
      </Stack>
      {got === null && <ReadFrom d={d} />}
    </>
  )
}

/** A readout's words: when, from which bag, whether the app read it by itself, what it left unknown. */
function readLine(rec: PetSocketRecord | null, readAt: number): string {
  const left = rec?.missing ?? []
  const missing = left.length > 0 ? ` Not in the bag, left unknown: ${left.join(', ')}.` : ''
  const how = rec?.auto === true ? ', found in your inventory export by itself' : ''
  return `Sockets read ${stamp(readAt)} from ${bagWords(rec?.bag ?? '')}${how}.${missing}`
}

/** The record's line: when the sockets were read and from which bag, or that they are unknown. */
function Status({ d }: { d: PetsData }): JSX.Element {
  const rec = d.sockets.record
  const readAt = rec?.readAt ?? null
  if (readAt === null) {
    const notes = rec?.entries.length ?? 0
    return <Typography variant="caption" color="text.secondary" data-testid="pets-sockets-status">{notes > 0 ? 'Your pet\'s sockets: only what you noted by hand.' : 'Your pet\'s sockets are unknown until you read them.'}</Typography>
  }
  return (
    <Typography variant="caption" color="text.secondary" data-testid="pets-sockets-status">
      {readLine(rec, readAt)}
    </Typography>
  )
}

export function PetSocketsRead({ d }: { d: PetsData }): JSX.Element {
  const [open, setOpen] = useState(false)
  const [read, setRead] = useState(false)
  return (
    <Box sx={{ mb: 1 }} data-testid="pets-sockets-read">
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
        <Status d={d} />
        <Button size="small" variant="outlined" onClick={() => setOpen((o) => !o)} data-testid="pets-sockets-read-open">
          {open ? 'Hide the steps' : (d.sockets.record?.readAt ?? null) === null ? "Read my pet's sockets" : 'Read them again'}
        </Button>
      </Stack>
      {open && (
        <Box sx={{ mt: 1, p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1 }}>
          <Steps />
          <ReadNow d={d} onDone={() => setRead(true)} />
          {read && (
            <Typography variant="caption" color="success.main" sx={{ display: 'block', mt: 0.5 }} data-testid="pets-sockets-read-done">
              Read. Give the items back to the pet and type <PetCheck /> if you have not yet.
            </Typography>
          )}
        </Box>
      )}
    </Box>
  )
}
