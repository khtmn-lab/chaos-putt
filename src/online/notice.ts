// Schmale Leiste oben in den Menüs für Hinweise mit einem Knopf (neue Version, Einladung).
interface Notice {
  key: string;
  text: string;
  action: string;
  run: () => void;
  closed?: () => void;
}

const root = document.createElement('div');
root.id = 'notices';
document.body.appendChild(root);

export function notify(n: Notice) {
  dismiss(n.key);
  const el = document.createElement('div');
  el.className = 'notice';
  el.dataset.key = n.key;
  el.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = n.text;
  const go = document.createElement('button');
  go.className = 'btn btn-primary';
  go.textContent = n.action;
  go.onclick = () => {
    el.remove();
    n.run();
  };
  const x = document.createElement('button');
  x.className = 'notice-close';
  x.textContent = '×';
  x.setAttribute('aria-label', 'Schließen');
  x.onclick = () => {
    el.remove();
    n.closed?.();
  };
  el.append(text, go, x);
  root.appendChild(el);
}

export function dismiss(key: string) {
  for (const el of root.querySelectorAll<HTMLElement>('.notice')) if (el.dataset.key === key) el.remove();
}
