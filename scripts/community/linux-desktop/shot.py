#!/usr/bin/env python3
"""shot.py FILE.png - a picture of the whole desktop, taken by KWin itself (Wayland windows are in it too).
shot.py --serve   - for each line on stdin, a JPEG on stdout after its length on a line of its own (view.mts)."""
import io
import os
import sys
import threading

import dbus
from PIL import Image

shot = dbus.Interface(dbus.SessionBus().get_object("org.kde.KWin", "/org/kde/KWin/ScreenShot2"), "org.kde.KWin.ScreenShot2")


def picture():
    r, w = os.pipe()
    got = []
    # Read while KWin writes: a pipe holds less than a picture.
    reader = threading.Thread(target=lambda: got.append(os.fdopen(r, "rb").read()))
    reader.start()
    facts = shot.CaptureWorkspace({"include-cursor": True, "native-resolution": True}, dbus.types.UnixFd(w))
    os.close(w)
    reader.join()
    size = (int(facts["width"]), int(facts["height"]))
    # QImage's numbers 16 to 18 are red first; the usual ones blue first.
    order = "RGBA" if int(facts["format"]) in (16, 17, 18) else "BGRA"
    return Image.frombuffer("RGBA", size, got[0], "raw", order, int(facts["stride"]), 1).convert("RGB")


if sys.argv[1] == "--serve":
    for _ in sys.stdin:
        jpeg = io.BytesIO()
        picture().save(jpeg, "JPEG", quality=80)
        sys.stdout.buffer.write(b"%d\n" % jpeg.tell() + jpeg.getvalue())
        sys.stdout.buffer.flush()
else:
    picture().save(sys.argv[1])
