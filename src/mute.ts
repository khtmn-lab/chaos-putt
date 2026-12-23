// Taste M: alles zusammen aus und wieder an.
import { keyOf } from './keys';
import { sfx } from './sound';

export function bindMute(onChange: (muted: boolean) => void) {
  window.addEventListener('keydown', (e) => {
    if (keyOf(e) !== 'm' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target;
    if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && el.type !== 'range')) return;
    const on = !sfx.muted;
    sfx.setMuted(on);
    onChange(on);
  });
}
