#!/usr/bin/env bash
# inside.sh view|TEST [arguments] - what linux-desktop.ps1 runs once the desktop is up. /app/app.AppImage is the companion, read only.
# /app/electron.zip in its place is Electron alone (resize only).
set -uo pipefail
what="${1:-view}"
shift || true
app=()
if [[ -f /app/app.AppImage ]]; then
  echo "Unpacking the AppImage ..."
  node --import /opt/desk/mts.mjs -e "import('/opt/desk/lib.mts').then((l) => l.unpack('/app/app.AppImage', '/home/player/app'))" || exit 1
  app=(/home/player/app/squashfs-root)
elif [[ -f /app/electron.zip ]]; then
  python3 -m zipfile -e /app/electron.zip /home/player/electron
  chmod -R +x /home/player/electron
  app=(bare:/home/player/electron)
fi
case "$what" in
  view | lock-own | lock-menu | lock-corner | lock-hold | resize | resize-after) exec node --import /opt/desk/mts.mjs "/opt/desk/$what.mts" "${app[@]}" "$@" ;;
  *) echo "unknown: $what (view, lock-own, lock-menu, lock-corner, lock-hold, resize, resize-after)"; exit 2 ;;
esac
