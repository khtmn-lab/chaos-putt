// Weicher Übergang: Das letzte Bild des alten Lochs liegt als Standbild über dem neuen und blendet aus.
const FADE = 800;

export class Crossfade {
  private still = document.createElement('canvas');
  private frame = 0;

  constructor(container: HTMLElement) {
    this.still.className = 'crossfade';
    this.still.hidden = true;
    container.appendChild(this.still);
  }

  /** Direkt nach dem Zeichnen aufrufen, danach darf das neue Loch gebaut werden */
  hold(source: HTMLCanvasElement) {
    cancelAnimationFrame(this.frame);
    // halbe Auflösung reicht für ein Bild, das sofort verschwindet
    this.still.width = Math.max(1, source.width >> 1);
    this.still.height = Math.max(1, source.height >> 1);
    this.still.getContext('2d')?.drawImage(source, 0, 0, this.still.width, this.still.height);
    this.still.style.transition = 'none';
    this.still.style.opacity = '1';
    this.still.hidden = false;
    // erst ausblenden, wenn das neue Loch wirklich zu sehen ist (der Aufbau dauert einen Moment)
    let wait = 3;
    const next = () => {
      if (--wait > 0) return void (this.frame = requestAnimationFrame(next));
      this.still.style.transition = `opacity ${FADE}ms ease-in-out`;
      this.still.style.opacity = '0';
      const started = performance.now();
      const end = () => {
        if (performance.now() - started < FADE) return void (this.frame = requestAnimationFrame(end));
        this.still.hidden = true;
        this.still.width = this.still.height = 1;
      };
      this.frame = requestAnimationFrame(end);
    };
    this.frame = requestAnimationFrame(next);
  }
}
