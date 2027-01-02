#!/usr/bin/env bash
# Build the two small test programs. Run by the Dockerfile.
set -euo pipefail
cd "$(dirname "$0")"
to="${1:-/usr/local/bin}"
xml="$(find /usr/share/plasma-wayland-protocols -name fake-input.xml)"
wayland-scanner client-header "$xml" fake-input.h
wayland-scanner private-code "$xml" fake-input.c
gcc -O2 -Wall -o "$to/desk" desk.c fake-input.c $(pkg-config --cflags --libs wayland-client x11 xext xfixes) -lm
gcc -O2 -Wall -o "$to/standin" standin.c $(pkg-config --cflags --libs gtk+-3.0)
