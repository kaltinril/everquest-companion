// spells/UnseenChip.tsx - "missing" / "not seen" ON A SUGGESTED SPELL (owner, 2026-12-27: "Probably just
// missing if they don't have the spell"). One chip for every place the Spell sets screen names such a spell: its
// row, the changes to a saved set and the mote advice. "missing" needs an exported spellbook (`unseenTag`).

import type { JSX } from 'react'
import { Chip } from '@mui/material'
import { unseenTag } from '@shared/spellSetAdvice'
import { TINY_CHIP } from './LoadoutRows'

export function UnseenChip({ exported }: { exported: boolean }): JSX.Element {
  return (
    <Chip
      size="small"
      color="warning"
      variant="outlined"
      label={unseenTag(exported)}
      data-testid="spell-suggest-unseen"
      title={exported ? 'It is not in the spellbook you exported.' : 'Check your spellbook first: the app has never seen you use this spell.'}
      sx={TINY_CHIP}
    />
  )
}
