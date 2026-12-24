// chat/ChatSourcePicker.tsx — "[Current log | Archive 1 | Archive 2 | etc | All]" (owner, 2026-12-06), over the
// archives the Log archive card shows for this character, newest first. Drawn only when there is an archive to pick;
// an archive's dates are its button's hover. While an archive is read the line beside says so: the first read of an
// archive folds its log, a minute or so; after that it is a file read (main/logArchive/chatArchive.ts).

import type { JSX } from 'react'
import { Stack, Typography } from '@mui/material'
import type { ChatArchiveList } from '@shared/chatArchive'
import { ViewToggle } from '../../components/ViewToggle'
import { formatDate } from '../../lib/formatDate'

function span(from: number | null, to: number | null): string {
  if (from === null || to === null) return 'An archived log'
  return `${formatDate(from)} to ${formatDate(to)}`
}

export function ChatSourcePicker({
  list,
  source,
  onSource,
  reading,
  failed
}: {
  list: ChatArchiveList
  source: string
  onSource: (next: string) => void
  reading: readonly string[]
  failed: readonly { label: string; reason: string }[]
}): JSX.Element | null {
  if (!list.on || list.archives.length === 0) return null
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1 }} useFlexGap>
      <ViewToggle
        label="Which log"
        value={source}
        options={[
          { value: 'live', label: 'Current log', testId: 'chat-source-live' },
          ...list.archives.map((a) => ({ value: `archive:${a.id}`, label: a.label, tip: span(a.from, a.to), testId: `chat-source-${a.label.replace(' ', '-').toLowerCase()}` })),
          { value: 'all', label: 'All', testId: 'chat-source-all' }
        ]}
        onChange={onSource}
        testId="chat-source"
      />
      {reading.length > 0 && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="chat-source-reading">
          Reading {reading.join(', ')}… the first time takes a minute or so
        </Typography>
      )}
      {failed.map((f) => (
        <Typography key={f.label} variant="caption" sx={{ color: 'warning.main' }} data-testid="chat-source-failed">
          {f.label} could not be read: {f.reason}
        </Typography>
      ))}
    </Stack>
  )
}
