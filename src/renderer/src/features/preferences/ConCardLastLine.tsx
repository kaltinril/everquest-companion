// ConCardLastLine: "Last con: a sand giant. Its card was shown." under the con card's switch, or why it was
// not (shared/conCardLast.ts; fork issue #52). It asks main again whenever a con is decided, and whenever a
// newer con reaches this window: a con the app refuses as a player's name is never decided by main.

import { type JSX, useEffect, useState } from 'react'
import { Typography } from '@mui/material'
import { conCardLastText, newestCon, type ConCardLast } from '@shared/conCardLast'
import type { ConsiderSnap } from '@shared/types'
import { useModule } from '../../lib/useModule'

export function ConCardLastLine(): JSX.Element | null {
  const newest = newestCon(useModule<ConsiderSnap>('consider') ?? [])
  const name = newest?.name
  const ts = newest?.ts
  const [last, setLast] = useState<ConCardLast | null | undefined>(undefined)

  useEffect(() => {
    let alive = true
    const ask = (): void => {
      void window.eq.getConCardLast(name === undefined || ts === undefined ? null : { name, ts }).then((l) => {
        if (alive) setLast(l)
      })
    }
    ask()
    const off = window.eq.onConCardLast(ask)
    return () => {
      alive = false
      off()
    }
  }, [name, ts])

  if (last === undefined) return null
  return (
    <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="pref-con-card-last">
      {conCardLastText(last)}
    </Typography>
  )
}
