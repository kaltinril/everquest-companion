// components/EditRefusedNotice.tsx - "your last change was not saved". Main refuses an edit the page
// sent for a character it had already left (main/ipc/shownCharacter.ts); the page redraws from the
// new character's own state, so without this the change would just be gone.

import { type JSX, useEffect, useState } from 'react'
import { Alert, Snackbar } from '@mui/material'

export const EDIT_REFUSED_SAID = 'Your last change was not saved: the character was switching. Switch back to make it again.'

export default function EditRefusedNotice(): JSX.Element {
  const [open, setOpen] = useState(false)
  useEffect(() => window.eq.onEditRefused(() => setOpen(true)), [])
  return (
    <Snackbar
      open={open}
      autoHideDuration={6000}
      onClose={(_e, why) => {
        if (why !== 'clickaway') setOpen(false)
      }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert severity="warning" data-testid="edit-refused" onClose={() => setOpen(false)}>
        {EDIT_REFUSED_SAID}
      </Alert>
    </Snackbar>
  )
}
