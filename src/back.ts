// Zurück-Knopf des Browsers: führt eine Menüseite zurück, statt das Spiel zu verlassen.
// Zu jeder Ebene gehört ein Eintrag im Verlauf. Welche Seite dort liegt, weiß nur dieser Stapel.

interface Hooks {
  /** Was über der Seite liegt und zuerst zugeht (Einstellungen, Pause) */
  layers: () => number;
  /** Eine Ebene zurück, wie mit dem Pfeil auf der Seite */
  back: (screen: string) => void;
}

const depthOf = (state: unknown) => {
  const d = (state as { depth?: unknown } | null)?.depth;
  return typeof d === 'number' && d >= 0 ? d : 0;
};

export class BackButton {
  private stack = ['home'];
  /** Ebene, auf der der Verlauf gerade steht */
  private at = depthOf(history.state);
  /** Der Browser springt gerade, bis dahin nichts ändern */
  private jumping = false;
  private queued = false;
  private url: string | null = null;

  constructor(private h: Hooks) {
    window.addEventListener('popstate', (e) => {
      this.at = depthOf(e.state);
      if (this.jumping) {
        this.jumping = false;
        this.settle();
        return;
      }
      if (this.at < this.want) this.h.back(this.stack[this.stack.length - 1]);
      this.later();
    });
  }

  /** Nach jedem Seitenwechsel: bekannte Seite = dorthin zurück, neue Seite = eine Ebene tiefer */
  visit(screen: string) {
    const i = this.stack.indexOf(screen);
    if (i >= 0) this.stack.length = i + 1;
    else this.stack.push(screen);
    this.later();
  }

  /** Adresse, die ab jetzt gelten soll, auch auf den anderen Ebenen */
  setUrl(url: string) {
    this.url = url;
    this.later();
  }

  /** Einstellungen oder Pause auf- oder zugegangen */
  update() {
    this.later();
  }

  private get want() {
    return this.stack.length - 1 + this.h.layers();
  }

  /** Gesammelt, weil manche Abläufe mehrere Seiten kurz hintereinander zeigen */
  private later() {
    if (this.queued) return;
    this.queued = true;
    setTimeout(() => {
      this.queued = false;
      this.settle();
    });
  }

  private settle() {
    if (this.jumping) return;
    const want = this.want;
    if (this.at > want) {
      this.jumping = true;
      history.go(want - this.at);
      return;
    }
    while (this.at < want) history.pushState({ depth: ++this.at }, '');
    if (this.url !== null) history.replaceState({ depth: this.at }, '', this.url);
  }
}
