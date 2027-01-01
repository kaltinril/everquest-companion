// spells/CopySet.tsx - "Copy as text" for the open spell set, suggested or saved.

import { type JSX, useState } from 'react'
import { Button } from '@mui/material'
import { copyLabel, copyText, type CopyResult } from '../../lib/clipboard'

export function CopySet({ text, testId }: { text: string; testId: string }): JSX.Element {
  const [copied, setCopied] = useState<CopyResult | null>(null)
  return (
    <Button size="small" sx={{ ml: 'auto' }} data-testid={testId} onClick={() => void copyText(text).then((ok) => setCopied({ text, ok }))}>
      {copyLabel(copied, text)}
    </Button>
  )
}
