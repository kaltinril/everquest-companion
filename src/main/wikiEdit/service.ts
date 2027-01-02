// wikiEdit/service.ts — Publish to wiki wired to Electron (plans/2026-11-29-gaps-publish.md). It reuses
// the Bot password the player saved for sending loot (Preferences; `wiki-observations.json`, the
// password through safeStorage), read-only: this file never writes that file. Its own session, so a
// publish never disturbs the loot sender's.
//
// OFF until the player signs in from the Publish dialog with a Bot password that carries the edit and
// create grants; nothing is written to the wiki without the Publish click on a review.

import { app } from 'electron'
import { join } from 'node:path'
import { asideHoldsSignIn, loadState } from '../dropObs/state'
import { unlockBotPassword } from '../secretStore'
import type { PublishMode, WikiPublishReply, WikiPublishStatus, WikiReviewReply, WikiSignInReply } from '../../shared/wikiPublish'
import { createEditClient } from './client'
import { createPublisher, type Credentials } from './publish'

const savedFile = (): string => join(app.getPath('userData'), 'wiki-observations.json')

async function credentials(): Promise<Credentials | null> {
  const s = loadState(savedFile())
  if (s.username === '' || s.passwordEnc === '') return null
  return { username: s.username, password: (await unlockBotPassword(s.passwordEnc)).password }
}

const publisher = createPublisher({ client: createEditClient({ fetch: (url, init) => globalThis.fetch(url, init) }), credentials })

export function wikiPublishStatus(): WikiPublishStatus {
  const s = loadState(savedFile())
  return { hasSavedPassword: s.username !== '' && s.passwordEnc !== '', keptSignIn: asideHoldsSignIn(savedFile()), signedInAs: publisher.signedInAs() }
}

export const wikiPublishSignIn = (): Promise<WikiSignInReply> => publisher.signIn()
export const wikiPublishReview = (title: string, draft: string, mode: PublishMode): Promise<WikiReviewReply> => publisher.review(title, draft, mode)
export const wikiPublishSend = (ticket: string, text: string): Promise<WikiPublishReply> => publisher.publish(ticket, text)
export const wikiPublishSignOut = (): void => publisher.forget()
