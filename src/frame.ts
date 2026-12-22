// Schutz vor Clickjacking: Das Spiel läuft nicht eingebettet in einer fremden Seite.
// GitHub Pages kann den passenden Header (frame-ancestors) nicht senden, darum hier. Muss der erste Import in main.ts sein.
if (window.top !== window.self) {
  const link = document.createElement('a');
  link.href = location.origin + location.pathname;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'Chaos Putt öffnen';
  document.body.replaceChildren(link);
  throw new Error('Chaos Putt läuft nicht in einem Frame');
}

export {};
