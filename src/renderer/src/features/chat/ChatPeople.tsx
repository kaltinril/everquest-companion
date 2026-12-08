// chat/ChatPeople.tsx — a player's name as the Chat tab draws it in the panel.

import type { JSX } from 'react'
import { Box } from '@mui/material'

/** A player's name. */
export function ChatName({ name }: { name: string }): JSX.Element {
  return (
    <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>
      {name}
    </Box>
  )
}
