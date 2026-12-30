/* standin: a window that stands where the game is, and writes down every click it gets.
 *   GDK_BACKEND=x11|wayland standin TITLE full|big|window
 * On X11 its class is eqgame.exe, as Wine's is. One line a click on stdout: "click x y". */
#include <gtk/gtk.h>

static gboolean press(GtkWidget *w, GdkEventButton *e, gpointer d) {
  (void)w; (void)d;
  g_print("click %.0f %.0f\n", e->x, e->y);
  return TRUE;
}
static gboolean draw(GtkWidget *w, cairo_t *c, gpointer d) {
  (void)w;
  cairo_set_source_rgb(c, 0.13, 0.27, 0.2);
  cairo_paint(c);
  cairo_set_source_rgb(c, 1, 1, 1);
  cairo_set_font_size(c, 28);
  cairo_move_to(c, 60, 900);
  cairo_show_text(c, d);
  return TRUE;
}
int main(int n, char **a) {
  setvbuf(stdout, NULL, _IOLBF, 0);
  g_set_prgname("eqgame.exe");
  gtk_init(&n, &a);
  GtkWidget *w = gtk_window_new(GTK_WINDOW_TOPLEVEL), *area = gtk_drawing_area_new();
  gtk_window_set_title(GTK_WINDOW(w), a[1]);
  gtk_window_set_default_size(GTK_WINDOW(w), 700, 500);
  gtk_widget_add_events(area, GDK_BUTTON_PRESS_MASK);
  g_signal_connect(area, "button-press-event", G_CALLBACK(press), NULL);
  g_signal_connect(area, "draw", G_CALLBACK(draw), a[1]);
  g_signal_connect(w, "destroy", gtk_main_quit, NULL);
  gtk_container_add(GTK_CONTAINER(w), area);
  if (n > 2 && !g_strcmp0(a[2], "big")) {
    gtk_window_set_decorated(GTK_WINDOW(w), FALSE);
    gtk_window_set_default_size(GTK_WINDOW(w), 1880, 960);
  }
  if (n > 2 && !g_strcmp0(a[2], "full")) gtk_window_fullscreen(GTK_WINDOW(w));
  gtk_widget_show_all(w);
  gtk_main();
  return 0;
}
