// conCardLast.ts: what became of the last con, in the one line under "Show a mob card when you con"
// (fork issue #52: a player whose cons drew no card had nothing in the app that said why).
//
// Main answers for the con the app window names, because every gate but one is main's: the switch, the
// minute after a close and the hidden overlays. The one that is not, a name read as a player's, never
// reaches main as a card at all, so that con is known only by being newer than main's last one.

/** Why a con put no card in sight, in the order the gates are asked. */
export type ConCardMiss = 'off' | 'closed' | 'hideKey' | 'hidden' | 'player'

export interface ConCardLast {
  readonly name: string
  /** The con line's own time. */
  readonly ts: number
  /** Null when the card was shown. */
  readonly miss: ConCardMiss | null
}

/** What the gates see at the moment of a con. */
export interface ConCardGates {
  /** The switch is on and the window exists. */
  readonly open: boolean
  /** Its card was closed less than a minute ago (`conCardSuppressed`). */
  readonly closed: boolean
  /** Hidden by the hide-all key. */
  readonly hideKey: boolean
  /** Out of sight for either reason: the key, or the automatic hiding. */
  readonly unseen: boolean
}

export function conCardMiss(g: ConCardGates): ConCardMiss | null {
  if (!g.open) return 'off'
  if (g.closed) return 'closed'
  if (g.hideKey) return 'hideKey'
  return g.unseen ? 'hidden' : null
}

/** A miss that means nothing was sent: the others hold a card the player cannot see yet. */
export function conCardWithheld(miss: ConCardMiss | null): boolean {
  return miss === 'off' || miss === 'closed'
}

/** The newest con the app window holds, players' too. */
export function newestCon(rows: readonly { mob: string; ts: number }[]): { name: string; ts: number } | null {
  let best: { mob: string; ts: number } | null = null
  for (const r of rows) if (best === null || r.ts >= best.ts) best = r
  return best === null ? null : { name: best.mob, ts: best.ts }
}

/**
 * The answer for the newest con the app window knows (`name` at `ts`). When main's last one is
 * not newer, a player's name is a con no card was ever asked for; anything else is main's own, or history.
 */
export function conCardLastFor(
  last: ConCardLast | null,
  newest: { name: string; ts: number } | null,
  isPlayer: (name: string) => boolean
): ConCardLast | null {
  if (newest === null) return last
  // The log stamps whole seconds: a player conned in the same second as the last mob is still the newer con.
  if (last !== null && last.ts > newest.ts) return last
  return isPlayer(newest.name) ? { ...newest, miss: 'player' } : last
}

const MISS: Record<ConCardMiss, string> = {
  off: 'No card: this was off.',
  closed: 'No card: you closed its card less than a minute before.',
  hideKey: 'No card in sight: the hide key had your overlays hidden.',
  hidden: 'No card in sight: "Hide overlays automatically" had your overlays hidden.',
  player: 'No card: a one-word name the app does not know counts as a player.'
}

export function conCardLastText(last: ConCardLast | null): string {
  if (last === null) return 'Last con: none since the app read your log.'
  return `Last con: ${last.name}. ${last.miss === null ? 'Its card was shown.' : MISS[last.miss]}`
}
