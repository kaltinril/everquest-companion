// pets/PetIdleSetting.tsx - the Pet Den's one setting for the pet idle alert (competitor plan W7, owner 2026-12-22):
// how many seconds your pet may stand still in your fight before the Alerts tab's "Pet idle in your fight" alert fires.
// On, off, sound and voice are that alert's, on the Alerts tab (shared/petIdle.ts).

import type { JSX } from 'react'
import { Stack, Typography } from '@mui/material'
import { PET_IDLE_MAX_SEC, PET_IDLE_MIN_SEC, petIdleSecOf } from '@shared/petIdle'
import DraftNumberField from '../../components/DraftNumberField'
import { Tooltip } from '../../lib/Tooltip'
import { usePetIdleSec } from './usePetIdleSec'

const TIP =
  'With "Pet idle in your fight" on (Alerts tab), warns when your pet has not swung for this long.'

export function PetIdleSetting(): JSX.Element {
  const [sec, setSec] = usePetIdleSec()
  // Stored once the typing is done (blur or Enter), held to the bounds, as the respawn alert's field.
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }} data-testid="pets-idle-alert">
      <Tooltip title={TIP}>
        <Typography variant="body2">Pet idle alert after</Typography>
      </Tooltip>
      <DraftNumberField
        size="small"
        label={`Seconds (${String(PET_IDLE_MIN_SEC)}-${String(PET_IDLE_MAX_SEC)})`}
        value={sec}
        parse={(text) => (text.trim() === '' ? undefined : petIdleSecOf(text))}
        onCommit={setSec}
        delayMs={null}
        sx={{ width: 132 }}
        slotProps={{ htmlInput: { min: PET_IDLE_MIN_SEC, max: PET_IDLE_MAX_SEC, 'data-testid': 'pets-idle-sec' } }}
      />
    </Stack>
  )
}
