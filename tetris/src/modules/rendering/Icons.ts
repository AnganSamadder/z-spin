// Small path icons share stroke weight and currentColor in every control.
const paths = {
  edit: 'M15 5l4 4 M4 16l13-13q1-1 2 0l2 2q1 1 0 2L8 20l-6 2z',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  film: 'M3 5q0-2 2-2h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2z M7 3v18 M17 3v18 M3 8h4 M17 8h4 M3 16h4 M17 16h4 M11 9l4 3-4 3z',
  keyboard:
    'M2 6q0-1 1-1h18q1 0 1 1v12q0 1-1 1H3q-1 0-1-1z M5 9h.2 M8.5 9h.2 M12 9h.2 M15.5 9h.2 M19 9h.2 M5 12h.2 M8.5 12h.2 M12 12h.2 M15.5 12h.2 M19 12h.2 M8 15.5h8',
  volume: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3z M16 9l6 6 M16 15l6-6',
  settings:
    'M9.4 4l.8-2h3.6l.8 2 1.8.7 2.1-.8L21 6.5l-.8 2.1.7 1.7 2 .8v3l-2 .8-.7 1.7.7 2-2.5 2.5-2-.8-1.8.7-.8 2h-3.6l-.8-2-1.7-.7-2.1.8L3 18.6l.8-2-.7-1.7-2-.8v-3l2-.8.7-1.7L3 6.5l2.6-2.6 2.1.8z M15.5 12.5a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0',
  dice: 'M3 6q0-3 3-3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3z M7 7h.1 M12 12h.1 M17 17h.1 M7 17h.1 M17 7h.1',
  wave: 'M2 7l4-3 6 4 6-4 4 3 M2 13l4-3 6 4 6-4 4 3 M2 19l4-3 6 4 6-4 4 3',
  play: 'M6 4l13 8-13 8z',
  pause: 'M8 5v14 M16 5v14',
  flag: 'M5 21V4C10 0 14 8 20 4V14C14 18 10 10 5 14',
  retry: 'M4 10a8.4 8.4 0 1 1 1 6 M3 4v6h6',
  shuffle: 'M3 6h3c6 0 6 12 12 12h3 M18 15l3 3-3 3 M3 18h3q2 0 4-3 M14 9q2-3 4-3h3 M18 3l3 3-3 3',
  chip: 'M5 5h14v14H5z M9 9h6v6H9z M9 2v3 M15 2v3 M9 19v3 M15 19v3 M2 9h3 M2 15h3 M19 9h3 M19 15h3',
  bot: 'M4 10q0-3 3-3h10q3 0 3 3v7q0 3-3 3H7q-3 0-3-3z M12 3v4 M10 3h2 M1 12v4 M23 12v4 M9 12v3 M15 12v3',
  bulb: 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9z M10 21h4',
  step: 'M4 5l11 7-11 7z M19 5v14',
  back: 'M20 5L9 12l11 7z M5 5v14',
  chart: 'M3 20V4 M3 20h18 M8 16v-4 M13 16V5 M18 16V9',
  right: 'M5 12h14 M13 6l6 6-6 6',
  left: 'M19 12H5 M11 6l-6 6 6 6',
  down: 'M12 5v14 M6 13l6 6 6-6',
  chevron: 'M6 9l6 6 6-6',
  ccw: 'M4 10a8 8 0 1 1 2 8 M4 4v6h6',
  cw: 'M20 10a8 8 0 1 0-2 8 M20 4v6h-6',
  drop: 'M5 4l7 6 7-6 M5 11l7 6 7-6 M4 21h16',
  close: 'M6 6l12 12 M6 18L18 6',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',
  upload: 'M12 15V3 M7 8l5-5 5 5 M4 16v5h16v-5',
  copy: 'M9 8h11v13H9z M15 8V3H4v13h5',
  check: 'M4 13l5 5L20 6',
};
type Icon = keyof typeof paths;
export function icon(item: HTMLElement, name: Icon): void {
  if (item.dataset.icon === name && item.firstElementChild?.tagName === 'svg') return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  item.querySelector(':scope > svg')?.remove();
  item.prepend(svg);
  item.dataset.icon = name;
}
export function icons(): void {
  document
    .querySelectorAll<HTMLElement>('[data-icon]')
    .forEach((e) => icon(e, e.dataset.icon as Icon));
}
