// buffs/DebuffAlertSetting.tsx - the Buffs tab's row for the "Debuffed" alert (queue item 7, U2; shared/debuffCure.ts):
// which debuffs on you it tells, and the shortest worth telling. On, off, sound and voice are that alert's, on the
// Alerts tab, as the pet idle alert's delay sits on the Pet Den.

import type { JSX } from 'react'
import { Stack, Typography } from '@mui/material'
import { DEBUFF_KINDS, DEBUFF_KIND_LABEL, DEBUFF_MIN_SEC_MAX, type DebuffKind } from '@shared/debuffCure'
import DraftNumberField from '../../components/DraftNumberField'
import { FilterChip, FilterChips } from '../../components/FilterChip'
import InfoTip from '../../lib/InfoTip'
import { useDebuffAlertPrefs } from './useDebuffAlertPrefs'

const TIP =
  'With the "Debuffed" alert on (Alerts tab), a banner names the debuff, its cure and who in your group can cast it.'

const KIND_TIP: Record<DebuffKind, string> = {
  poison: 'Hangs poison counters: Cure Poison.',
  disease: 'Hangs disease counters: Cure Disease. Most attack slows do too.',
  curse: 'Hangs curse counters: Remove Curse.',
  slow: 'Slows your attacks.',
  root: 'Roots you.',
  snare: 'Slows your movement.',
  other: 'Anything else: a stat or resist debuff. No cure spell removes these.'
}

export function DebuffAlertSetting(): JSX.Element {
  const [prefs, setPrefs] = useDebuffAlertPrefs()
  const toggle = (k: DebuffKind, on: boolean): void =>
    setPrefs({ ...prefs, kinds: on ? [...prefs.kinds, k] : prefs.kinds.filter((x) => x !== k) })
  return (
    <Stack
      direction="row"
      data-testid="buffs-debuff-alert"
      sx={{ alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', columnGap: 1, rowGap: 0.5, mt: 0.5 }}
    >
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        Debuffed alert:
      </Typography>
      <InfoTip title={TIP} label={TIP} testId="buffs-debuff-alert-info" />
      <FilterChips label="Debuffs to tell">
        {DEBUFF_KINDS.map((k) => (
          <FilterChip
            key={k}
            label={DEBUFF_KIND_LABEL[k]}
            on={prefs.kinds.includes(k)}
            onChange={(on) => toggle(k, on)}
            title={KIND_TIP[k]}
            testId={`buffs-debuff-kind-${k}`}
          />
        ))}
      </FilterChips>
      <DraftNumberField
        size="small"
        label="At least (s)"
        value={prefs.minSec}
        parse={(text) => (text.trim() === '' || !Number.isFinite(Number(text)) ? undefined : Math.min(DEBUFF_MIN_SEC_MAX, Math.max(0, Math.round(Number(text)))))}
        onCommit={(minSec) => setPrefs({ ...prefs, minSec })}
        delayMs={null}
        sx={{ width: 104 }}
        slotProps={{ htmlInput: { min: 0, max: DEBUFF_MIN_SEC_MAX, 'data-testid': 'buffs-debuff-min-sec' } }}
      />
    </Stack>
  )
}
