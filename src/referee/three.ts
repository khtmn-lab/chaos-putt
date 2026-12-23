// three.js ohne Grafikkarte, nur für den Prüfer (siehe vite.referee.config.ts)
// @ts-expect-error three liefert dafür keine Typen
export * from '../../node_modules/three/build/three.core.js';

const nothing: any = new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), set: () => true, apply: () => nothing });
export class WebGLRenderer {
  constructor() {
    return nothing;
  }
}
export class PMREMGenerator {
  constructor() {
    return nothing;
  }
}
