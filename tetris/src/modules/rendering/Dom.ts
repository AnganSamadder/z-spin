export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const item = document.getElementById(id);
  if (!item) throw new Error('Missing control ' + id);
  return item as T;
}

export const button = (id: string) => element<HTMLButtonElement>(id);
export const input = (id: string) => element<HTMLInputElement>(id);
export const select = (id: string) => element<HTMLSelectElement>(id);
export const dialog = (id: string) => element<HTMLDialogElement>(id);

// beforetoggle closes the current session synchronously. A browser may
// deliver its queued close after the same element has opened again.
export function onDismiss(panel: HTMLDialogElement, dispose: () => void): void {
  const end = (event: Event) => {
    if (event.type === 'close' ? panel.open : (event as ToggleEvent).newState !== 'closed') return;
    panel.removeEventListener('beforetoggle', end);
    panel.removeEventListener('close', end);
    dispose();
  };
  panel.addEventListener('beforetoggle', end);
  panel.addEventListener('close', end);
}

export function text(id: string, value: string | number): void {
  const e = element(id);
  const next = String(value);
  if (e.textContent !== next) e.textContent = next;
}

export function time(ms: number, decimals = true): string {
  const seconds = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    pad(Math.floor(seconds / 60)) +
    ':' +
    pad(seconds % 60) +
    (decimals ? '.' + Math.floor((ms % 1000) / 100) : '')
  );
}

export function quantity(value: number, label: string): string {
  return value + ' ' + label + (value === 1 ? '' : 's');
}
