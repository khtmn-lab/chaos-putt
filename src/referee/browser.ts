// Der Prüfer rechnet Schläge ohne Browser nach. Was game.ts sonst vom Browser braucht (Bild, Ton, Eingaben), ist hier
// eine Attrappe, die alles schluckt. Muss vor allen anderen Modulen geladen werden.
const target = () => {};
const dummy: any = new Proxy(target, {
  get: (_, key) => {
    if (key === Symbol.toPrimitive) return () => 0;
    if (key === Symbol.iterator) return () => [][Symbol.iterator]();
    if (key === 'then') return undefined;
    if (key === 'length' || key === 'width' || key === 'height' || key === 'clientWidth' || key === 'clientHeight') return 1;
    return dummy;
  },
  set: () => true,
  apply: () => dummy,
  construct: () => dummy,
});
const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const fake: Record<string, unknown> = {
  document: dummy,
  localStorage: store,
  sessionStorage: store,
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
  matchMedia: () => ({ matches: false, addEventListener: () => {} }),
  Image: dummy,
  AudioContext: undefined,
  devicePixelRatio: 1,
};
const g = globalThis as any;
const win = new Proxy(g, { get: (t, k) => (k in fake ? fake[k as string] : k === 'addEventListener' ? () => {} : k === 'window' ? win : t[k]) });
for (const [key, value] of Object.entries({ ...fake, window: win })) if (g[key] === undefined || key.endsWith('Storage')) Object.defineProperty(g, key, { value, configurable: true, writable: true });
export {};
