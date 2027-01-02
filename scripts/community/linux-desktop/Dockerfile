# A KDE Plasma desktop on Wayland, for testing the Linux app as a player on Bazzite or Fedora KDE has it: a real
# kwin_wayland with XWayland in it. How to use it: docs/community/agent/LINUX_DESKTOP.md and README.md here.
# Everything comes from Fedora's own packages. Fedora 44 is pinned by its digest. Fedora keeps only the newest build of a package, so
# Plasma cannot be pinned the same way: the build stops when it gets another version than PLASMA; `--build-arg PLASMA=any` takes
# what there is. The versions are printed at every start.
FROM fedora:44@sha256:15da97ed9aa94dd3d92c3925eb89520f6c80e07ea7ee24cba848d1f8b6912b3e

RUN dnf -y --setopt=install_weak_deps=False install \
      kwin kwin-wayland plasma-workspace plasma-workspace-wayland plasma-desktop breeze-cursor-theme \
      xorg-x11-server-Xwayland dbus-daemon dbus-tools qt6-qttools \
      mesa-dri-drivers mesa-libEGL mesa-libgbm \
      dejavu-sans-fonts dejavu-sans-mono-fonts google-noto-sans-fonts \
      gtk3 nss alsa-lib libXScrnSaver libsecret at-spi2-atk libXtst xdg-utils \
      nodejs24 python3 python3-dbus python3-pillow \
      xprop xwininfo xev xinput xdotool xrandr \
      procps-ng iproute strace gdb-headless file findutils which \
      gcc pkgconf-pkg-config gtk3-devel wayland-devel libX11-devel libXtst-devel plasma-wayland-protocols-devel \
  && dnf clean all
ARG PLASMA=6.8.4
RUN rpm -q fedora-release-common kwin plasma-workspace xorg-x11-server-Xwayland mesa-dri-drivers nodejs24 | tee /etc/desktop-versions \
  && got="$(rpm -q --qf '%{VERSION}' kwin)" \
  && if [ "$PLASMA" != any ] && [ "$got" != "$PLASMA" ]; then echo "Fedora now has KWin $got, not $PLASMA. Build with -Plasma any to take it."; exit 1; fi
# KWin asks for a real-time priority that a container does not give, and does not start without it.
RUN setcap -r /usr/bin/kwin_wayland

COPY tools /opt/desk/src
RUN bash /opt/desk/src/build.sh

RUN useradd --create-home --uid 1000 player && install -d -m 1777 /tmp/.X11-unix && install -d -o player /out
COPY session.sh inside.sh shot.py mts.mjs *.mts /opt/desk/
COPY bare /opt/desk/bare
USER player
WORKDIR /home/player
ENTRYPOINT ["bash", "/opt/desk/session.sh", "bash", "/opt/desk/inside.sh"]
