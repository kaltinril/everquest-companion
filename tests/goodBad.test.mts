// Colorblind-friendly colours (owner, 2026-12-04; shared/goodBad.ts): the palette swap in theme.ts,
// the World map's marks, the colours' contrast on the app's grounds, the helpers every good / bad
// colour outside the tokens draws through, the sites the sweep routed through them, and which buttons
// that delete or reset are red and which amber (owner, 2026-12-24).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'
import { Button } from '@mui/material'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import {
  COLORBLIND_KEY,
  GOOD_BAD_COLORBLIND,
  GOOD_BAD_COLORBLIND_LIGHT,
  GOOD_BAD_STANDARD,
  GOOD_BAD_VAR,
  UPGRADE_COLOR,
  goodBadPalette,
  goodBadTint,
  goodBadVar,
  goodBadVars,
  readColorblind,
  withAlphaHex
} from '../src/shared/goodBad.ts'
import { contrastRatio } from '../src/shared/quests/questLegend.ts'
import { theme, themeFor } from '../src/renderer/src/theme/theme.ts'
import { WORLD_THEMES, WORLD_THEMES_COLORBLIND, worldTheme } from '../src/renderer/src/features/maps/world/worldTheme.ts'

const ROLES = ['good', 'bad', 'warn'] as const
const src = (rel: string): string => readFileSync(new URL(`../src/${rel}`, import.meta.url), 'utf8')

/** Hue in degrees of a `#rrggbb`. */
function hue(hex: string): number {
  const v = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => c / 255)
  const mx = Math.max(r, g, b)
  const d = mx - Math.min(r, g, b)
  if (d === 0) return 0
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

test('the standard look is the theme exactly as it was: same palette, nothing on :root', () => {
  // The options theme.ts built its one theme from before the switch existed.
  const before = createTheme({
    palette: {
      mode: 'dark',
      background: { default: '#0f1115', paper: '#171a21' },
      primary: { main: '#d9b25f' },
      secondary: { main: '#6fb3d2' },
      success: { main: '#5fbf72' },
      warning: { main: '#e0a94a' }
    }
  })
  // JSON drops the palette's helper functions, which are new objects per theme; every colour stays.
  // `upgrade` is a token of its own added beside them (Malkil, 2026-12-28), tested below.
  const { upgrade: _new, ...rest } = themeFor(false).palette
  assert.equal(JSON.stringify(rest), JSON.stringify(before.palette))
  assert.equal(themeFor(false).palette.error.main, '#f44336', "MUI's own dark red, untouched")
  assert.equal(themeFor(false).palette.error.light, '#e57373')
  assert.equal(themeFor(false).palette.error.dark, '#d32f2f')
  const overrides = themeFor(false).components?.MuiCssBaseline?.styleOverrides as Record<string, unknown>
  assert.equal(overrides[':root'], undefined, 'no custom properties, so every goodBadVar keeps its own shade')
  assert.equal(theme, themeFor(false), 'the exported theme is the standard look')
})

test('the colorblind look swaps the three good / bad tokens and nothing else', () => {
  const std = themeFor(false).palette
  const cb = themeFor(true).palette
  assert.equal(cb.success.main, GOOD_BAD_COLORBLIND.good)
  assert.equal(cb.error.main, GOOD_BAD_COLORBLIND.bad)
  assert.equal(cb.warning.main, GOOD_BAD_COLORBLIND.warn)
  for (const k of ['primary', 'secondary', 'info', 'background', 'text', 'divider', 'mode'] as const) {
    assert.deepEqual(cb[k], std[k], `${k} is the same in both looks`)
  }
  const overrides = themeFor(true).components?.MuiCssBaseline?.styleOverrides as Record<string, unknown>
  assert.deepEqual(overrides[':root'], goodBadVars(true), ':root carries the set for colours outside the tokens')
  assert.ok('*::-webkit-scrollbar' in overrides, 'and keeps the scrollbars')
  assert.deepEqual(themeFor(true).components?.MuiPopper, themeFor(false).components?.MuiPopper, 'and the popup bounds')
  assert.equal(themeFor(true), themeFor(true), 'each look is built once')
})

test('the standard set names the standard tokens; the colorblind set is Okabe-Ito blue, orange, yellow', () => {
  assert.equal(GOOD_BAD_STANDARD.good, themeFor(false).palette.success.main)
  assert.equal(GOOD_BAD_STANDARD.bad, themeFor(false).palette.error.main)
  assert.equal(GOOD_BAD_STANDARD.warn, themeFor(false).palette.warning.main)
  assert.deepEqual(GOOD_BAD_COLORBLIND, { good: '#56b4e9', bad: '#e69f00', warn: '#f0e442' })
  assert.deepEqual(GOOD_BAD_COLORBLIND_LIGHT, { good: '#0072b2', bad: '#d55e00', warn: '#e69f00' })
  assert.equal(goodBadPalette(false), GOOD_BAD_STANDARD)
  assert.equal(goodBadPalette(true), GOOD_BAD_COLORBLIND)
})

test('red-green safe: good is blue, bad is orange, and no colorblind colour is green', () => {
  for (const set of [GOOD_BAD_COLORBLIND, GOOD_BAD_COLORBLIND_LIGHT]) {
    assert.ok(hue(set.good) >= 190 && hue(set.good) <= 215, `good ${set.good} is blue (${hue(set.good).toFixed(0)})`)
    assert.ok(hue(set.bad) >= 20 && hue(set.bad) <= 45, `bad ${set.bad} is orange (${hue(set.bad).toFixed(0)})`)
    for (const role of ROLES) {
      const h = hue(set[role])
      assert.ok(h < 75 || h > 165, `${role} ${set[role]} is not green (${h.toFixed(0)})`)
    }
  }
  assert.notEqual(GOOD_BAD_COLORBLIND.bad, GOOD_BAD_COLORBLIND.warn, 'bad and caution stay apart')
})

test('"can be upgraded" has a colour of its own in both looks: purple, readable, never the amber of a better item', () => {
  for (const colorblind of [false, true]) {
    const { palette } = themeFor(colorblind)
    const { main, contrastText } = palette.upgrade
    assert.equal(main, colorblind ? UPGRADE_COLOR.colorblind : UPGRADE_COLOR.standard)
    assert.ok(contrastText !== '', 'MUI draws a chip in it')
    assert.ok(hue(main) >= 250 && hue(main) <= 335, `${main} is purple (${hue(main).toFixed(0)})`)
    for (const other of ['warning', 'success', 'error', 'primary', 'secondary'] as const) {
      const gap = Math.abs(hue(main) - hue(palette[other].main))
      assert.ok(Math.min(gap, 360 - gap) >= 30, `apart from ${other}`)
    }
    for (const ground of ['#0f1115', '#171a21']) assert.ok(contrastRatio(main, ground) >= 4.5, `${main} on ${ground}`)
  }
})

test('every colorblind colour passes WCAG AA for text on both dark grounds', () => {
  for (const ground of ['#0f1115', '#171a21']) {
    for (const role of ROLES) {
      const c = contrastRatio(GOOD_BAD_COLORBLIND[role], ground)
      assert.ok(c >= 4.5, `${role} ${GOOD_BAD_COLORBLIND[role]} on ${ground}: ${c.toFixed(2)}`)
    }
  }
})

test('the World map: unchanged with the switch off; blue / caution / orange marks with it on', () => {
  for (const style of ['dark', 'paint', 'parch', 'ink'] as const) {
    const std = WORLD_THEMES[style]
    const cb = WORLD_THEMES_COLORBLIND[style]
    assert.equal(worldTheme(style, false), std)
    assert.equal(worldTheme(style, true), cb)
    const set = std.light ? GOOD_BAD_COLORBLIND_LIGHT : GOOD_BAD_COLORBLIND
    assert.equal(cb.ready, set.good, `${style} ready arc`)
    assert.deepEqual(cb.fit, { even: set.good, hard: set.warn, green: std.fit.green, deadly: set.bad }, `${style} level rings`)
    assert.equal(cb.best, GOOD_BAD_COLORBLIND.good, 'the best badge keeps its dark star text readable')
    const { ready: _r, fit: _f, best: _b, ...rest } = cb
    const { ready: _r2, fit: _f2, best: _b2, ...stdRest } = std
    assert.deepEqual(rest, stdRest, `${style}: nothing else moves`)
    // A dark ground: AA text contrast. A light ground takes the paper set, which never reads worse
    // than the standard marks did there.
    for (const [cbc, stc] of [[cb.ready, std.ready], [cb.fit.even, std.fit.even], [cb.fit.hard, std.fit.hard], [cb.fit.deadly, std.fit.deadly]]) {
      const floor = std.light ? contrastRatio(stc, std.bg) - 0.01 : 4.5
      assert.ok(contrastRatio(cbc, std.bg) >= floor, `${style}: ${cbc} on ${std.bg} (${stc} before)`)
    }
  }
  assert.deepEqual(WORLD_THEMES.dark.fit, { even: '#5fbf72', hard: '#e0a94a', green: '#9aa0ab', deadly: '#e07a6a' }, 'the old FIT_RING')
  assert.equal(WORLD_THEMES.dark.best, '#5fbf72')
})

test('a colour outside the tokens: its own shade off, the set on, through one custom property per role', () => {
  assert.equal(goodBadVar('good', '#6ee89a'), 'var(--eqc-good, #6ee89a)')
  assert.equal(goodBadVar('bad', '#e8776a'), 'var(--eqc-bad, #e8776a)')
  assert.equal(goodBadTint('good', 'rgb(76, 175, 80)', 18), 'color-mix(in srgb, var(--eqc-good, rgb(76, 175, 80)) 18%, transparent)')
  assert.deepEqual(goodBadVars(false), {})
  assert.deepEqual(goodBadVars(true), { '--eqc-good': '#56b4e9', '--eqc-bad': '#e69f00', '--eqc-warn': '#f0e442' })
  assert.deepEqual(Object.keys(goodBadVars(true)).sort(), Object.values(GOOD_BAD_VAR).sort())
})

test('an alpha suffix: unchanged on a plain colour, the same opacity by color-mix on a goodBadVar', () => {
  assert.equal(withAlphaHex('#e8b45f', '66'), '#e8b45f66')
  assert.equal(withAlphaHex('rgba(255,255,255,0.38)', '66'), 'rgba(255,255,255,0.38)66', 'byte for byte what the call site wrote before')
  assert.equal(withAlphaHex(goodBadVar('good', '#7fd18b'), '66'), 'color-mix(in srgb, var(--eqc-good, #7fd18b) 40%, transparent)')
  assert.equal(withAlphaHex(goodBadVar('good', '#7fd18b'), '55'), 'color-mix(in srgb, var(--eqc-good, #7fd18b) 33.3%, transparent)')
})

test('the stored switch: "1" is on, anything else (a fresh install) is off', () => {
  assert.equal(COLORBLIND_KEY, 'eq.colorblind')
  assert.equal(readColorblind('1'), true)
  for (const raw of [null, '', '0', 'true', 'on']) assert.equal(readColorblind(raw), false, String(raw))
})

test('the sweep: good / bad colours outside the tokens go through goodBadVar or a token', () => {
  const pins: [string, RegExp][] = [
    // The Gear row hover draws Best in slot's compare table (owner, 2026-12-12), whose Diff takes the theme's tokens.
    ['renderer/src/features/gear/GearCompareCard.tsx', /import \{ CompareLine, CompareTable \} from '\.\/BisParts'/],
    ['renderer/src/features/gear/BisParts.tsx', /DIFF_COLOUR: Readonly<Record<StatPair\['ahead'\], string>> = \{ best: 'success\.main', worn: 'error\.main'/],
    ['renderer/src/features/pets/PetsPlan.tsx', /const LOSS = goodBadVar\('bad', '#f2665c'\)/],
    ['renderer/src/features/pets/PetsPlan.tsx', /r\.vsNow >= 0 \? 'success\.main' : LOSS/],
    ['renderer/src/features/pets/PetsWish.tsx', /color: 'success\.main' \}\}>\{gainText\(r\.gain\)\}/],
    ['renderer/src/features/gaps/PublishDialog.tsx', /add: \{ bgcolor: goodBadTint\('good', 'rgb\(76, 175, 80\)', 18\) \}, del: \{ bgcolor: \(t: Theme\) => alpha\(t\.palette\.error\.main, 0\.18\)/],
    ['renderer/src/features/gaps/QuestCopyDialog.tsx', /goodBadTint\('good', 'rgb\(76, 175, 80\)', 22\)/],
    ['renderer/src/features/gear/BisParts.tsx', /goodBadTint\('good', 'rgb\(102, 187, 106\)', 18\)/],
    ['renderer/src/features/character/SlotGrid.tsx', /bgcolor: \(t: Theme\) => alpha\(t\.palette\.error\.main, 0\.08\)/],
    ['renderer/src/features/maps/world/WorldZones.tsx', /stroke=\{ctx\.theme\.fit\[z\.level\.fit\]\}/],
    ['renderer/src/features/maps/world/WorldMapView.tsx', /worldTheme\(prefs\.style, useColorblind\(\)\)/],
    ['renderer/src/overlay/respawnOverlayTone.ts', /DUE = goodBadVar\('good', '#7fd18b'\)\s+export const SEEN = goodBadVar\('bad', '#ff6b8a'\)/],
    ['renderer/src/overlay/SkyQuestsOverlay.tsx', /const READY = goodBadVar\('good', '#7fd18b'\)/],
    ['renderer/src/overlay/SwingOverlay.tsx', /const DUE = goodBadVar\('good', '#7fd18b'\)/],
    ['renderer/src/overlay/OverlayHeader.tsx', /const LIVE = goodBadVar\('good', '#5fbf72'\)/]
  ]
  for (const [file, re] of pins) assert.match(src(file), re, file)
  // An alpha suffix cannot follow a var(): the call sites that appended one now go through withAlphaHex.
  assert.doesNotMatch(src('renderer/src/overlay/respawnOverlayRows.tsx'), /\$\{(tone|SEEN|DUE)\}[0-9a-f]{2}/)
  assert.doesNotMatch(src('renderer/src/overlay/SkyQuestsOverlay.tsx'), /\$\{READY\}[0-9a-f]{2}/)
})

test("no renderer code spells MUI's error red as a literal: it is error.main", () => {
  const hits: string[] = []
  let files = 0
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.(tsx?|css|html)$/.test(name)) {
        files++
        readFileSync(p, 'utf8')
          .split(/\r?\n/)
          .forEach((line, i) => {
            const t = line.trim()
            if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return
            if (/#f44336\b|rgba?\(\s*244\s*,\s*67\s*,\s*54\b/i.test(line)) hits.push(`${p}:${String(i + 1)}`)
          })
      }
    }
  }
  walk(fileURLToPath(new URL('../src/renderer/', import.meta.url)))
  assert.ok(files > 500, `walked ${String(files)} files`)
  assert.deepEqual(hits, [])
})

// A button that deletes or resets (owner, 2026-12-24: "Red and follow the color settings the user choses", then
// "maybe less dangerous things like resetting should stay amber?"; STYLE_GUIDE.md, "Colour, type, spacing"). RED
// (`error`): the player loses something they made or gave the app. AMBER (`warning`): it goes back to a default, or is
// redone in a few clicks, or what it came from stays.

test("a red button is the setting's bad colour, an amber one its caution: orange and yellow with the colorblind look on", () => {
  const draw = (colorblind: boolean, color: 'error' | 'warning', variant: 'text' | 'outlined' | 'contained'): string =>
    renderToStaticMarkup(createElement(ThemeProvider, { theme: themeFor(colorblind) }, createElement(Button, { color, variant }, 'Reset')))
  for (const [color, role] of [['error', 'bad'], ['warning', 'warn']] as const) {
    for (const variant of ['text', 'outlined', 'contained'] as const) {
      const prop = variant === 'contained' ? 'containedBg' : `${variant}Color`
      assert.match(draw(false, color, variant), new RegExp(`--variant-${prop}:${GOOD_BAD_STANDARD[role]}`), `${color} ${variant}, standard`)
      assert.match(draw(true, color, variant), new RegExp(`--variant-${prop}:${GOOD_BAD_COLORBLIND[role]}`), `${color} ${variant}, colorblind`)
    }
  }
})

/** AMBER: `file: what the button says` (a filled-in value is "…") -> what is not lost. */
const AMBER = new Map([
  ['components/OverlayResetDialog.tsx: Reset', 'place, size, lock, transparency and text size go to their defaults; what an overlay shows is kept'],
  ['components/OverlayResetDialog.tsx: Reset and turn on', 'the same reset, then the overlay is opened'],
  ['features/gaps/NpcGiftNote.tsx: Put back / Remove', 'leaves a giver out of the page; "Put back" takes its place'],
  ['features/chat/ChatPeople.tsx: Remove', 'a marker on a name, picked again in a click or two'],
  ['features/gear/BisAims.tsx: Clear', 'the sets of targets are one click away'],
  ['features/gear/BisTargets.tsx: Clear targets', 'a few numbers, typed again or filled by the buttons beside it'],
  ['features/gear/BisView.tsx: Reset board', "back to the preset's tiers; saved tier lists stay"],
  ['features/gear/BisView.tsx: Reset arrangement', 'every item goes back to the slot the sheet chose'],
  ['features/gear/TierBoard.tsx: Clear tiers', 'Start from puts a preset or a saved list back'],
  ['features/leveling/guide/GuideJourneyControls.tsx: Start over from now', "moves the run's start time; the log history stays"],
  ['features/macros/ButtonSelection.tsx: Remove tag', 'Undo brings the tag back'],
  ['features/macros/GameFileSend.tsx: Discard', 'Undo brings the changes back'],
  ['features/macros/GameFileSend.tsx: Restore', 'the current file is kept as the last copy'],
  ['features/macros/LayoutsMenu.tsx: Reset', 'Undo brings the old buttons back'],
  ['features/maps/PackLevelPanel.tsx: Clear all', 'Undo brings back what Towns and single zones had of their own'],
  ['features/maps/world/WorldLineSettings.tsx: Reset to style defaults', "the line looks go to the map style's own"],
  ['features/overview/OverviewCustomize.tsx: Reset', 'the cards go to the default page; added widgets are kept, turned off'],
  ['features/preferences/CursorDrawingGrid.tsx: Clear', 'Cancel keeps the old drawing'],
  ['features/preferences/CursorIconSetting.tsx: Remove picture', "the player's own file and the drawing stay"],
  ['features/preferences/HotkeyField.tsx: Clear hotkey', 'one key press sets it again'],
  ['features/preferences/HotkeyField.tsx: Forget …', 'one key press sets it again'],
  ['features/profiles/ClassComboEditor.tsx: Reset to detected', 'goes back to what the log says; picked again in a few clicks'],
  ['features/quests/QuestStepsParts.tsx: Clear', 'a tick on a step the page no longer has'],
  ['features/spells/SpellSetRestore.tsx: Restore', 'the app keeps a copy of the file first'],
  ['features/spells/SuggestedSwap.tsx: Remove', 'a pick that is not used now; Swap picks it again']
])

/** PLAIN (no colour of its own), by reason. A new button that deletes or resets is red, amber, or named here. */
const PLAIN = new Map([
  [
    'opens the question; the step in it has the colour',
    [
      'components/OverlayToggleList.tsx: Reset …',
      'components/WikiSignInLine.tsx: Delete stored credentials',
      'features/macros/GameFileSend.tsx: Discard',
      'features/macros/GameFileSend.tsx: Restore',
      'features/quests/QuestStartOver.tsx: Start over',
      'features/spells/ClearSpellSets.tsx: Clear all sets…',
      'features/spells/SpellSetRestore.tsx: Restore this copy',
      'features/timers/ClearAllClocks.tsx: Clear all'
    ]
  ],
  [
    'clears a filter, a search, ticks or a selection',
    [
      'features/aa/AaView.tsx: Clear the level filter',
      'features/aa/AaView.tsx: Clear the search',
      'features/achievements/AchievementsView.tsx: Clear checked ( / )',
      'features/leveling/RangeStatsPanel.tsx: Clear selection',
      'features/macros/ButtonSelection.tsx: Clear',
      'features/maps/PackPickPanel.tsx: Remove …',
      'features/maps/world/WorldFilters.tsx: Clear all',
      'features/maps/world/WorldFilters.tsx: Clear the search',
      'features/maps/world/WorldSide.tsx: Clear filters',
      'features/quests/QuestFilterControls.tsx: Clear filters',
      'features/spells/SpellSetList.tsx: Clear'
    ]
  ],
  [
    'the x or star that takes one entry off a list, and puts it back in a click or two',
    [
      "features/chat/ChatPeople.tsx: Remove …'s marker",
      'features/combat/ScopeStatus.tsx: Remove …',
      'features/gaps/GapRecipePanel.tsx: Remove …',
      'features/gear/BisParts.tsx: Remove from wish list / Add to wishlist',
      'features/maps/PackLevelPanel.tsx: Clear the own choices of …',
      'features/loot/motes/MoteTargetPanel.tsx: Forget this item',
      'features/loot/motes/MoteTargetPanel.tsx: Remove these copies',
      'features/quests/QuestPlanParts.tsx: Remove … from the plan',
      'features/wishlist/WishGroups.tsx: Remove …',
      'features/wishlist/WishStar.tsx: Remove … from your wish list / Add … to your wish list',
      'features/wishlist/WishToggle.tsx: Remove … from your wish list / Add … to your wish list'
    ]
  ],
  ['a note of one word, typed again at once', ['features/pets/PetSocketNote.tsx: Forget']]
])

const DELETES = /\b(delete|remove|reset|clear|discard|restore|forget|start over|wipe|erase|uninstall)\b/i
const BUTTONS = /^(Button|IconButton|MenuItem|ActionButton|ConfirmButton|Confirm)$/

/** The words an expression draws, both sides of a condition; a value the app fills in is "…". */
function wordsIn(e: ts.Node): string[] {
  if (ts.isStringLiteralLike(e)) return [e.text]
  if (ts.isTemplateExpression(e)) return [e.head.text + e.templateSpans.map((s) => `…${s.literal.text}`).join('')]
  if (ts.isConditionalExpression(e)) return [...wordsIn(e.whenTrue), ...wordsIn(e.whenFalse)]
  if (ts.isJsxText(e)) return [e.text.replace(/\s+/g, ' ').trim()].filter((t) => t !== '')
  if (ts.isJsxExpression(e)) return e.expression === undefined ? [] : wordsIn(e.expression)
  if (ts.isJsxElement(e)) return e.children.flatMap(wordsIn)
  return []
}

/** What a button says: a question's `action`, else its own words, else its name. */
function saysOf(el: ts.JsxOpeningElement | ts.JsxSelfClosingElement, sf: ts.SourceFile): string {
  const attr = (name: string): string[] => {
    const a = el.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === name)
    return a !== undefined && ts.isJsxAttribute(a) && a.initializer !== undefined ? wordsIn(a.initializer) : []
  }
  const own = ts.isJsxOpeningElement(el) ? el.parent.children.flatMap(wordsIn) : []
  const said = [attr('action'), own, attr('label'), attr('aria-label'), attr('title')].find((w) => w.length > 0) ?? []
  return said.join(' / ')
}

type Look = 'red' | 'amber' | 'plain'

/** Every button in the app whose words delete or reset, as `file: words`, with its colour. */
function deleteButtons(): { key: string; look: Look }[] {
  const root = fileURLToPath(new URL('../src/renderer/src/', import.meta.url))
  const out: { key: string; look: Look }[] = []
  for (const rel of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!rel.endsWith('.tsx')) continue
    const sf = ts.createSourceFile(rel, readFileSync(join(root, rel), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    const visit = (n: ts.Node): void => {
      if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && BUTTONS.test(n.tagName.getText(sf))) {
        const says = saysOf(n, sf)
        const color = n.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText(sf) === 'color')?.getText(sf) ?? ''
        const look = color.includes('error') ? 'red' : color.includes('warning') ? 'amber' : 'plain'
        if (DELETES.test(says)) out.push({ key: `${rel.replaceAll('\\', '/')}: ${says}`, look })
      }
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  return out
}

test('a button that deletes or resets is red, unless nothing is lost: then it is amber, and on the list', () => {
  const found = deleteButtons()
  const keys = (look: Look): string[] => [...new Set(found.filter((b) => b.look === look).map((b) => b.key))].sort()
  assert.deepEqual(keys('amber'), [...AMBER.keys()].sort(), 'amber: each on the list with what is not lost, and nothing on the list in another colour')
  assert.deepEqual(keys('plain'), [...PLAIN.values()].flat().sort(), 'no colour: use color="error", or name it with its reason')
  // The scan sees the red ones: a question's step, a button that does it at once, and a small icon.
  const red = new Set(keys('red'))
  for (const key of [
    'features/alerts/AlertsView.tsx: Reset',
    'features/alerts/MySoundsDialog.tsx: Remove',
    'features/bosses/BossIcons.tsx: Clear',
    'features/chat/ChatNoiseDialog.tsx: Delete …',
    'features/gaps/GapRowEdit.tsx: Reset',
    'features/gaps/GapRowButtons.tsx: Remove capture',
    'features/gaps/MobPicture.tsx: Delete it',
    'features/gaps/PasteZone.tsx: Discard',
    'features/gaps/UnsortedPictures.tsx: Remove',
    'features/gear/BisStartFrom.tsx: Delete this saved tier list',
    'features/inventory/LoadoutGear.tsx: Forget',
    'features/overview/OverviewCustomize.tsx: Remove …',
    'features/overview/OverviewWidgetSettings.tsx: Press again to remove / Remove widget',
    'features/posky/QuestFilterBar.tsx: Confirm reset / Reset turn-ins',
    'features/preferences/WikiKeySetting.tsx: Delete',
    'features/quests/QuestStartOver.tsx: Start over',
    'features/timers/ClearAllClocks.tsx: Clear all',
    'features/timers/RespawnEditDialog.tsx: Start over'
  ]) assert.ok(red.has(key), key)
})

test("the shared question's step is gold unless its use says otherwise", () => {
  const send = src('renderer/src/features/macros/GameFileSend.tsx')
  assert.match(send, /color = 'primary'/)
  assert.match(send, /variant="contained"\s+color=\{color\}/)
})
