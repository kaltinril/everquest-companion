// linuxLaunch.test.mts — the native Linux build's start: X11 for the overlays, the speech switch,
// and nothing at all on Windows or a Mac (shared/linuxLaunch.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  linuxChromiumSwitches,
  needsX11Relaunch,
  ozoneOnCommandLine,
  wantedOzonePlatform,
  x11RelaunchArgs
} from '../src/shared/linuxLaunch'

const WAYLAND = { WAYLAND_DISPLAY: 'wayland-0', XDG_SESSION_TYPE: 'wayland' }
const ARGV = ['/opt/eqc/everquest-companion-ce', '--some-flag']

test('Windows and Mac launches are untouched', () => {
  for (const platform of ['win32', 'darwin'] as const) {
    assert.deepEqual(linuxChromiumSwitches(platform), [])
    assert.equal(needsX11Relaunch({ platform, argv: ARGV, env: WAYLAND, e2e: false }), false)
  }
})

test('Linux turns on the system voice through speech-dispatcher', () => {
  assert.deepEqual(linuxChromiumSwitches('linux'), [{ name: 'enable-speech-dispatcher' }])
})

test('a Wayland session started without the switch starts again under X11, once', () => {
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: WAYLAND, e2e: false }), true)
  assert.deepEqual(x11RelaunchArgs(ARGV), ['--some-flag', '--ozone-platform=x11'])
  // The second start carries the marker and the switch: either one stops a loop.
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: { ...WAYLAND, EQ_X11_RELAUNCHED: '1' }, e2e: false }), false)
  assert.equal(
    needsX11Relaunch({ platform: 'linux', argv: [...ARGV, '--ozone-platform=x11'], env: WAYLAND, e2e: false }),
    false
  )
})

test('no relaunch on X11, under e2e, or when the player asks for Wayland', () => {
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: { DISPLAY: ':0' }, e2e: false }), false)
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: WAYLAND, e2e: true }), false)
  const wayland = { ...WAYLAND, EQ_OZONE_PLATFORM: 'wayland' }
  assert.equal(wantedOzonePlatform(wayland), 'wayland')
  assert.equal(needsX11Relaunch({ platform: 'linux', argv: ARGV, env: wayland, e2e: false }), false)
  assert.equal(wantedOzonePlatform({}), 'x11')
})

test('the switch is read in both spellings', () => {
  assert.equal(ozoneOnCommandLine(['x', '--ozone-platform=wayland']), 'wayland')
  assert.equal(ozoneOnCommandLine(['x', '--ozone-platform', 'x11']), 'x11')
  assert.equal(ozoneOnCommandLine(['x', '--ozone-platform-hint=auto']), null)
  assert.equal(ozoneOnCommandLine(['x']), null)
})

/** Load the real config without starting Electron or a dev server. */
function configuredLaunchArgs(env: NodeJS.ProcessEnv = {}, platform: NodeJS.Platform = 'linux'): string | undefined {
  const script = `
    import { createRequire } from 'node:module';
    const require = createRequire(import.meta.url);
    require('electron-vite');
    require('@vitejs/plugin-react');
    Object.defineProperty(process, 'platform', { value: ${JSON.stringify(platform)} });
    await import('./electron.vite.config.ts');
    console.log(JSON.stringify({ args: process.env.ELECTRON_CLI_ARGS }));
  `
  const output = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    encoding: 'utf8',
    env: {
      ...process.env,
      ...WAYLAND,
      NODE_ENV_ELECTRON_VITE: 'development',
      ELECTRON_CLI_ARGS: undefined,
      EQ_OZONE_PLATFORM: undefined,
      EQ_X11_RELAUNCHED: undefined,
      EQ_E2E: undefined,
      ...env
    }
  })
  return (JSON.parse(output.trim()) as { args?: string }).args
}

test('dev config selects XWayland before Electron starts, preserving forwarded arguments', () => {
  assert.equal(configuredLaunchArgs(), JSON.stringify(['--ozone-platform=x11']))
  const argv = ['--inspect=9229', '--some-flag', 'a path with spaces']
  const configured = configuredLaunchArgs({ ELECTRON_CLI_ARGS: JSON.stringify(argv) })
  assert.equal(configured, JSON.stringify([...argv, '--ozone-platform=x11']))
  assert.ok(configured)
  assert.equal(needsX11Relaunch({
    platform: 'linux', argv: JSON.parse(configured) as string[], env: WAYLAND, e2e: false
  }), false)
  assert.equal(configuredLaunchArgs({ ELECTRON_CLI_ARGS: configured }), configured)
})

test('dev config preserves explicit ozone flags and the native Wayland opt-out', () => {
  for (const argv of [['--ozone-platform=wayland'], ['--ozone-platform', 'wayland'], ['--ozone-platform=x11']]) {
    const args = JSON.stringify(argv)
    assert.equal(configuredLaunchArgs({ ELECTRON_CLI_ARGS: args }), args)
  }
  assert.equal(configuredLaunchArgs({ EQ_OZONE_PLATFORM: 'wayland' }), undefined)
})

test('dev config leaves non-Wayland sessions, other platforms, builds, and e2e alone', () => {
  for (const env of [
    { WAYLAND_DISPLAY: '' },
    { NODE_ENV_ELECTRON_VITE: 'production' },
    { NODE_ENV_ELECTRON_VITE: undefined },
    { EQ_E2E: '1' }
  ]) assert.equal(configuredLaunchArgs(env), undefined)
  for (const platform of ['win32', 'darwin'] as const) {
    assert.equal(configuredLaunchArgs({}, platform), undefined)
  }
})
