/* desk: a mouse that goes through the COMPOSITOR, and a ruler for what the X server says meanwhile.
 *
 * It asks KWin for its fake input device (org_kde_kwin_fake_input), so KWin itself decides which window is under the
 * pointer, and XWayland is told exactly what it is told with a real mouse. xdotool and XTEST speak to the X server and skip that.
 *
 * Commands on stdin, one a line. Each is answered with one line:
 *   move X Y | down | up      put the pointer there; the left button (down 273: the right one)
 *   key CODE 1|0              a key of the keyboard, by its evdev number
 *   wheel N                   turn the wheel, + is down
 *   ext NAME                  does the X server have this extension: yes|no
 *   pointer                   QueryPointer: "x y window-under-it"
 *   cursor                    XFIXES: "drawn|blank WxH" - is there a picture of a pointer?
 *   rect WIN                  where the X server has a window: "x y w h"
 *   shape WIN X Y W H         set its input shape (what the mouse can hit) to one rectangle
 *   shapeof WIN               its input shape: "n: x,y wxh ..."
 *   nosync WIN                take _NET_WM_SYNC_REQUEST_COUNTER off it
 *   path HZ WIN press|free X Y [MS X Y]...
 *                             go to the first point, press, glide from point to point with HZ moves a second, let go.
 *                             A sample about every 4 ms, then "ok". The columns, all on one clock:
 *                             t askedX askedY queryX queryY x y w h configures allowCommits counter
 *                             (t: ms of the monotonic clock, the one process.hrtime() reads; configures: ConfigureNotify events of WIN so far; allowCommits: KWin's
 *                             _XWAYLAND_ALLOW_COMMITS, -1 when unset; counter: the window's last sync counter)
 */
#include <X11/Xlib.h>
#include <X11/Xatom.h>
#include <X11/extensions/Xfixes.h>
#include <X11/extensions/shape.h>
#include <X11/extensions/sync.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <wayland-client.h>
#include "fake-input.h"

static struct org_kde_kwin_fake_input *fake;
static struct wl_display *wl;
static Display *x;

static void found(void *d, struct wl_registry *r, uint32_t name, const char *what, uint32_t version) {
  (void)d;
  if (strcmp(what, "org_kde_kwin_fake_input") == 0)
    fake = wl_registry_bind(r, name, &org_kde_kwin_fake_input_interface, version < 4 ? version : 4);
}
static void lost(void *d, struct wl_registry *r, uint32_t name) { (void)d; (void)r; (void)name; }
static const struct wl_registry_listener listener = {found, lost};

static double now(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return t.tv_sec * 1000.0 + t.tv_nsec / 1e6;
}
static void until(double at) {
  double left = at - now();
  if (left <= 0) return;
  struct timespec t = {(time_t)(left / 1000), (long)(fmod(left, 1000) * 1e6)};
  nanosleep(&t, NULL);
}
static void move(double px, double py) {
  org_kde_kwin_fake_input_pointer_motion_absolute(fake, wl_fixed_from_double(px), wl_fixed_from_double(py));
  wl_display_flush(wl);
}
static void press(unsigned which, int down) {
  org_kde_kwin_fake_input_button(fake, which, down ? 1 : 0);
  wl_display_roundtrip(wl);
}
static void button(int down) { press(0x110, down); }
static void pointer(int *px, int *py, Window *over) {
  Window root;
  int a, b;
  unsigned mask;
  XQueryPointer(x, DefaultRootWindow(x), &root, over, px, py, &a, &b, &mask);
}
static int quiet(Display *d, XErrorEvent *e) { (void)d; (void)e; return 0; }
static void rect(Window w, int *at) {
  XWindowAttributes a;
  Window c;
  at[0] = at[1] = at[2] = at[3] = -1;
  if (!w || !XGetWindowAttributes(x, w, &a)) return;
  XTranslateCoordinates(x, w, DefaultRootWindow(x), 0, 0, &at[0], &at[1], &c);
  at[2] = a.width;
  at[3] = a.height;
}
static long prop(Window w, const char *name, int last, long none) {
  Atom type;
  int fmt;
  unsigned long n = 0, more;
  unsigned char *v = NULL;
  long got = none;
  if (w && XGetWindowProperty(x, w, XInternAtom(x, name, False), 0, 4, False, AnyPropertyType, &type, &fmt, &n, &more, &v) == Success && v && n && fmt == 32)
    got = ((long *)v)[last ? n - 1 : 0];
  if (v) XFree(v);
  return got;
}
static long configures;
static void sample(double px, double py, Window w, XID counter) {
  int qx, qy, r[4];
  Window over;
  XSyncValue v;
  long long c = -1;
  pointer(&qx, &qy, &over);
  rect(w, r);
  if (counter && XSyncQueryCounter(x, counter, &v)) c = ((long long)XSyncValueHigh32(v) << 32) | XSyncValueLow32(v);
  while (XPending(x)) {
    XEvent e;
    XNextEvent(x, &e);
    if (e.type == ConfigureNotify) configures++;
  }
  printf("%.1f %.0f %.0f %d %d %d %d %d %d %ld %ld %lld\n", now(), px, py, qx, qy, r[0], r[1], r[2], r[3], configures,
         prop(w, "_XWAYLAND_ALLOW_COMMITS", 0, -1), c);
}
static void path(double hz, Window w, int press, double *p, int n) {
  XID counter = prop(w, "_NET_WM_SYNC_REQUEST_COUNTER", 1, 0);
  if (w) XSelectInput(x, w, StructureNotifyMask);
  XSync(x, False);
  configures = 0;
  move(p[0], p[1]);
  until(now() + 250);
  if (press) button(1);
  until(now() + 120);
  double start = now(), at = 0, seen = -100, step = 1000.0 / hz;
  for (int i = 2; i + 2 < n; i += 3) {
    double ms = p[i], x0 = i == 2 ? p[0] : p[i - 2], y0 = i == 2 ? p[1] : p[i - 1];
    for (double t = step; t <= ms + 0.01; t += step) {
      until(start + at + t);
      double f = t / ms, px = x0 + (p[i + 1] - x0) * f, py = y0 + (p[i + 2] - y0) * f;
      if (px != x0 || py != y0 || p[i + 1] != x0 || p[i + 2] != y0) move(px, py);
      if (at + t - seen >= 4) { sample(px, py, w, counter); seen = at + t; }
    }
    at += ms;
  }
  if (press) button(0);
  if (w) XSelectInput(x, w, 0);
}

int main(void) {
  setvbuf(stdout, NULL, _IOLBF, 0);
  wl = wl_display_connect(NULL);
  if (!wl) { fprintf(stderr, "no Wayland display\n"); return 1; }
  wl_registry_add_listener(wl_display_get_registry(wl), &listener, NULL);
  wl_display_roundtrip(wl);
  if (!fake) { fprintf(stderr, "KWin offers no fake input here\n"); return 1; }
  org_kde_kwin_fake_input_authenticate(fake, "desk", "test mouse");
  wl_display_roundtrip(wl);
  x = XOpenDisplay(NULL);
  if (!x) { fprintf(stderr, "no X display\n"); return 1; }
  XSetErrorHandler(quiet);
  int ev, er;
  XSyncQueryExtension(x, &ev, &er);
  XSyncInitialize(x, &ev, &er);
  XFixesQueryExtension(x, &ev, &er);
  char line[8192], word[16];
  while (fgets(line, sizeof line, stdin)) {
    double a, b;
    unsigned long w = 0;
    if (sscanf(line, "%15s", word) != 1) continue;
    if (!strcmp(word, "move") && sscanf(line, "%*s %lf %lf", &a, &b) == 2) { move(a, b); wl_display_roundtrip(wl); puts("ok"); }
    else if (!strcmp(word, "down")) { press(sscanf(line, "%*s %lf", &a) == 1 ? (unsigned)a : 0x110, 1); puts("ok"); }
    else if (!strcmp(word, "up")) { press(sscanf(line, "%*s %lf", &a) == 1 ? (unsigned)a : 0x110, 0); puts("ok"); }
    else if (!strcmp(word, "key") && sscanf(line, "%*s %lf %lf", &a, &b) == 2) { org_kde_kwin_fake_input_keyboard_key(fake, (unsigned)a, b > 0); wl_display_flush(wl); puts("ok"); }
    else if (!strcmp(word, "wheel") && sscanf(line, "%*s %lf", &a) == 1) { org_kde_kwin_fake_input_axis(fake, 0, wl_fixed_from_double(a * 15)); wl_display_flush(wl); puts("ok"); }
    else if (!strcmp(word, "ext")) { char name[64] = ""; int o, e, r; sscanf(line, "%*s %63s", name); puts(XQueryExtension(x, name, &o, &e, &r) ? "yes" : "no"); }
    else if (!strcmp(word, "pointer")) { int px, py; Window o; pointer(&px, &py, &o); printf("%d %d 0x%lx\n", px, py, o); }
    else if (!strcmp(word, "rect") && sscanf(line, "%*s %li", &w) == 1) { int r[4]; rect(w, r); printf("%d %d %d %d\n", r[0], r[1], r[2], r[3]); }
    else if (!strcmp(word, "cursor")) {
      XFixesCursorImage *c = XFixesGetCursorImage(x);
      int drawn = 0;
      for (int i = 0; c && i < c->width * c->height; i++) drawn |= (c->pixels[i] & 0xffffffffu) != 0;
      printf("%s %dx%d\n", drawn ? "drawn" : "blank", c ? c->width : 0, c ? c->height : 0);
      if (c) XFree(c);
    } else if (!strcmp(word, "shape")) {
      int r[4];
      if (sscanf(line, "%*s %li %d %d %d %d", &w, &r[0], &r[1], &r[2], &r[3]) == 5) {
        XRectangle one = {r[0], r[1], r[2], r[3]};
        XShapeCombineRectangles(x, w, ShapeInput, 0, 0, &one, 1, ShapeSet, Unsorted);
        XSync(x, False);
      }
      puts("ok");
    } else if (!strcmp(word, "shapeof") && sscanf(line, "%*s %li", &w) == 1) {
      int n = 0, order;
      XRectangle *r = XShapeGetRectangles(x, w, ShapeInput, &n, &order);
      printf("%d:", n);
      for (int i = 0; i < n && i < 8; i++) printf(" %d,%d %dx%d", r[i].x, r[i].y, r[i].width, r[i].height);
      puts("");
      if (r) XFree(r);
    } else if (!strcmp(word, "nosync") && sscanf(line, "%*s %li", &w) == 1) {
      XDeleteProperty(x, w, XInternAtom(x, "_NET_WM_SYNC_REQUEST_COUNTER", False));
      XSync(x, False);
      puts("ok");
    } else if (!strcmp(word, "path")) {
      double p[600];
      int n = 0, used = 0;
      char how[8];
      if (sscanf(line, "%*s %lf %li %7s%n", &a, &w, how, &used) < 3) { puts("bad"); continue; }
      for (char *q = line + used, *end; n < 600; q = end) { double v = strtod(q, &end); if (end == q) break; p[n++] = v; }
      path(a, w, !strcmp(how, "press"), p, n);
      puts("ok");
    } else puts("bad");
  }
  return 0;
}
