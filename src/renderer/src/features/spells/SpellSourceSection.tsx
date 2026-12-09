// spells/SpellSourceSection.tsx — WHERE TO GET THIS SPELL, on its page (owner, 2026-12-08, Kunark launch: which
// spells are sold and where, which only drop; "well based on what's at the vendors you can help me do updates").
//
// Every seller: the wiki's spell page rows and the merchants the player's own log saw quote or sell the scroll
// (`spellVendors`), the log's marked "seen by you" with the player's price. A merchant the log saw that the
// page does not list is the wiki help: the editor link ABOVE the rows to paste, in the page's own
// `where_to_obtain` layout (WIKI.md), and a copy button. Nothing is posted. The log cannot tell a vendor's stock
// from a player's resell (WIKI.md), so the rows say "from your log, check before saving".

import { type JSX, useMemo } from 'react'
import { Box, Link, Stack, Typography } from '@mui/material'
import { wikiEditUrl } from '@shared/gapUrls'
import { zoneBaseName } from '@shared/gapWikiZone'
import { spellNameKey, spellSourceOf, spellSourceText, spellWhereAddText, vendorRowsBySpell, type SpellSeller } from '@shared/spellSource'
import { copperText, SPELL_VENDORS_MODULE, type SpellVendorsSnap } from '@shared/spellVendors'
import { useModule } from '../../lib/useModule'
import { useLevelUnlocks } from '../leveling/useLevelUnlocks'
import { CopyButton } from '../combat/CopyButton'

function SellerLine({ s }: { s: SpellSeller }): JSX.Element {
  const where = s.zone !== undefined ? ` (${s.zone})` : ''
  const price = s.copper !== undefined ? `, ${copperText(s.copper)}` : ''
  const from = s.seen ? (s.onWiki ? 'seen by you, on the wiki' : 'seen by you, not on the wiki page') : 'the wiki'
  return (
    <Typography variant="body2" data-testid="spell-source-seller" data-seen={s.seen ? 'yes' : 'no'}>
      {s.merchant}
      {where}
      {price}{' '}
      <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
        {from}
      </Typography>
    </Typography>
  )
}

export default function SpellSourceSection({ name }: { name: string }): JSX.Element | null {
  const data = useLevelUnlocks()
  const snap = useModule<SpellVendorsSnap>(SPELL_VENDORS_MODULE)
  const spell = useMemo(() => data.spells.find((s) => spellNameKey(s.name) === spellNameKey(name)), [data.spells, name])
  const src = useMemo(() => {
    const seen = vendorRowsBySpell(Array.isArray(snap) ? snap : []).get(spellNameKey(name))
    return spellSourceOf(spell?.obtain, seen)
  }, [snap, spell, name])
  if (name === '') return null
  const add = spellWhereAddText(src, (spell?.obtain?.vendors?.length ?? 0) > 0, zoneBaseName)
  return (
    <Box data-testid="spell-source-section" data-kind={src.kind}>
      <Typography variant="overline" sx={{ color: 'text.secondary' }}>
        Where to get it
      </Typography>
      {src.sellers.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {spellSourceText(src)}
        </Typography>
      ) : (
        <Stack spacing={0.25}>
          {src.sellers.map((s) => (
            <SellerLine key={`${s.merchant}-${s.zone ?? ''}`} s={s} />
          ))}
        </Stack>
      )}
      {add !== '' && (
        <Stack spacing={0.5} sx={{ mt: 1 }} data-testid="spell-source-wiki-add">
          <Typography variant="caption" sx={{ color: 'warning.main' }}>
            The wiki page does not list a vendor your log saw. From your log, check before saving: add to its where_to_obtain.
          </Typography>
          <Link href={wikiEditUrl(name)} target="_blank" rel="noreferrer" variant="body2">
            Edit {name} on the wiki
          </Link>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
            <Box component="pre" sx={{ m: 0, p: 1, flexGrow: 1, fontSize: 12, whiteSpace: 'pre-wrap', bgcolor: 'background.default', borderRadius: 1 }}>
              {add}
            </Box>
            <CopyButton getText={() => add} title="Copy the rows to add" />
          </Stack>
        </Stack>
      )}
    </Box>
  )
}
