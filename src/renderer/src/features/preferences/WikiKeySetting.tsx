// WikiKeySetting — Preferences > Wiki key: the player's own eqlwiki API key (owner, 2026-12-23;
// requirements/wiki-traffic.md; main/wikiKey.ts keeps it). Not the Bot password of Loot to the wiki:
// saved, tested and deleted apart. The key is typed here, sent to main once and never read back.
//
// ONE BORDER: PreferencesView wraps each item in an outlined Paper, so this renders a bare Stack.

import { type JSX, useState } from 'react'
import { Alert, Button, Link, Stack, TextField, Typography } from '@mui/material'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import { WIKI_KEY_SAID, WIKI_KEYS_URL, wikiKeyWords, type WikiKeyReply, type WikiKeyStatus } from '@shared/wikiKey'
import { LINUX_KEYRING_HINT } from '@shared/secretBackend'
import { hostPlatform } from '../../lib/hostPlatform'
import { useWikiKeyStatus } from '../../lib/useWikiKeyStatus'

function StateLine({ status }: { status: WikiKeyStatus }): JSX.Element {
  const accepted = status.state === 'accepted'
  const wrong = status.state === 'rejected' || status.unreadable === true
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid="wiki-key-state" data-state={status.state}>
      {accepted && <CheckCircleIcon fontSize="small" color="success" />}
      <Typography variant="body2" sx={{ color: wrong ? 'warning.main' : accepted ? 'text.primary' : 'text.secondary' }}>
        {wikiKeyWords(status)}
      </Typography>
    </Stack>
  )
}

/** What the key is for, and how to make one. */
function About(): JSX.Element {
  return (
    <>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {WIKI_KEY_SAID.free} Optional: the rest of the app works without one. With your own key, Copy on Wiki Gaps reads the live wiki page and
        gives you the whole page to paste, and mob pages can show live drop numbers.
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        To get one, sign in to the wiki, open{' '}
        <Link href={WIKI_KEYS_URL} target="_blank" rel="noopener noreferrer">
          Special:ApiKeys
        </Link>
        , make a key and paste it here. It is not the Bot password used by Loot to the wiki. It stays encrypted on this
        PC and is sent only to eqlwiki.com.
      </Typography>
    </>
  )
}

export function WikiKeySetting(): JSX.Element {
  const status = useWikiKeyStatus()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const run = (action: Promise<WikiKeyReply>, onOk?: () => void): void => {
    setBusy(true)
    setMsg(null)
    void action
      .then((r) => {
        setMsg({ ok: r.ok, text: r.message })
        if (r.ok) onOk?.()
      })
      .catch(() => setMsg({ ok: false, text: 'That did not work. Try again.' }))
      .finally(() => setBusy(false))
  }

  if (status === null) return <Typography variant="body2">Loading…</Typography>
  const hasKey = status.state !== 'none'
  const canSave = !busy && status.encryptionAvailable && key.trim() !== ''
  const save = (): void => {
    if (canSave) run(window.eq.wikiKeySave(key), () => setKey(''))
  }
  return (
    <Stack spacing={1.25} data-testid="pref-wiki-key">
      <About />
      <StateLine status={status} />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
        <TextField
          size="small"
          type="password"
          label="Wiki key"
          placeholder={hasKey ? 'saved (paste to replace)' : ''}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          slotProps={{ htmlInput: { 'data-testid': 'wiki-key-input', autoComplete: 'off', spellCheck: false } }}
        />
        <Button size="small" variant="contained" disabled={!canSave} onClick={save} data-testid="wiki-key-save">
          Save
        </Button>
        <Button
          size="small"
          disabled={busy || !hasKey || status.state === 'rejected'}
          onClick={() => run(window.eq.wikiKeyTest())}
          data-testid="wiki-key-test"
        >
          Test
        </Button>
        <Button
          size="small"
          color="error"
          disabled={busy || (!hasKey && status.unreadable !== true)}
          onClick={() => run(window.eq.wikiKeyDelete())}
          data-testid="wiki-key-delete"
        >
          Delete
        </Button>
      </Stack>
      {!status.encryptionAvailable && (
        <Typography variant="caption" sx={{ color: 'warning.main' }}>
          {WIKI_KEY_SAID.noEncryption}
          {hostPlatform() === 'linux' && ` ${LINUX_KEYRING_HINT}`}
        </Typography>
      )}
      {msg !== null && (
        <Alert severity={msg.ok ? 'success' : 'warning'} onClose={() => setMsg(null)} data-testid="wiki-key-message">
          {msg.text}
        </Alert>
      )}
    </Stack>
  )
}
