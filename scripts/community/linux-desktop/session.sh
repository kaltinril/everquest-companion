#!/usr/bin/env bash
# session.sh COMMAND... - start the desktop, run COMMAND in it, and stop with COMMAND's exit code. Runs in the container.
# The desktop is kwin_wayland with XWayland in it, on a screen that exists in memory only.
#   PLASMA=0  without the panel and wallpaper (plasmashell)
set -uo pipefail
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/1000}" SCREEN="${SCREEN:-1920x1080}"
OUT="${OUT:-/out}"
export OUT LANG=C.UTF-8 XDG_CURRENT_DESKTOP=KDE KDE_FULL_SESSION=true KDE_SESSION_VERSION=6 NO_AT_BRIDGE=1
if [[ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ]]; then
  cat /etc/desktop-versions
  exec dbus-run-session -- bash "$0" "$@" 2>"$OUT/dbus.log"
fi
if [[ "${1:-}" == --inside ]]; then
  shift
  dbus-update-activation-environment DISPLAY WAYLAND_DISPLAY XAUTHORITY >/dev/null 2>&1
  if [[ "${PLASMA:-1}" == 1 ]]; then
    kbuildsycoca6 >/dev/null 2>&1
    plasmashell --no-respawn >"$OUT/plasmashell.log" 2>&1 &
    sleep 8
  fi
  "$@" >"$OUT/console.txt" 2>&1
  echo $? >"$XDG_RUNTIME_DIR/exit"
  exit 0
fi
# The two switches let the test mouse and the screenshots in; on a player's PC KWin asks which program it is first.
export XDG_SESSION_TYPE=wayland KWIN_WAYLAND_NO_PERMISSION_CHECKS=1 KWIN_SCREENSHOT_NO_PERMISSION_CHECKS=1
printf '#!/bin/bash\nexec bash %q --inside %s\n' "$0" "$(printf '%q ' "$@")" >"$XDG_RUNTIME_DIR/run.sh"
chmod +x "$XDG_RUNTIME_DIR/run.sh"
# KWin's own output goes to a file; what COMMAND says is shown.
: >"$OUT/console.txt"
tail -n +1 -f "$OUT/console.txt" &
kwin_wayland --virtual --width "${SCREEN%x*}" --height "${SCREEN#*x}" --xwayland --no-lockscreen --no-global-shortcuts \
  --exit-with-session "$XDG_RUNTIME_DIR/run.sh" >"$OUT/kwin.log" 2>&1
sleep 1
exit "$(cat "$XDG_RUNTIME_DIR/exit" 2>/dev/null || echo 99)"
