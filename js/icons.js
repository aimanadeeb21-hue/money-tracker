// Every icon is one line drawn on a 24 by 24 grid.
export const ICONS = {
  cart: 'M3 4h2l2.4 11h10l2-8H6.5M9 20h.01M17 20h.01', petrol: 'M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M3 20h13M8 8h3M14 11h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', glove: 'M7 12V7a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v4a5 5 0 0 1-3 4.5V17H8v-2.5A3 3 0 0 1 7 12zM8 21h8', gym: 'M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12',
  star: 'M12 3l2.6 5.6 6 .7-4.4 4.2 1.1 6L12 16.6 6.7 19.5l1.1-6L3.4 9.3l6-.7z', bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', apps: 'M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4',
  car: 'M4 16v-4l2-5h12l2 5v4zM7 16v2M17 16v2M4 12h16', plus: 'M12 5v14M5 12h14', uni: 'M2 9l10-5 10 5-10 5zM6 11.5V16c3 2.5 9 2.5 12 0v-4.5', dots: 'M5 12h.01M12 12h.01M19 12h.01',
  bag: 'M4 8h16l-1 12H5zM8 8a4 4 0 0 1 8 0', work: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16', up: 'M4 18l6-6 4 4 6-8M15 8h5v5', gift: 'M4 9h16v4H4zM6 13h12v7H6zM12 9v11M12 9c-5 0-5-5-2-5 1.5 0 2 2.5 2 5zM12 9c5 0 5-5 2-5-1.5 0-2 2.5-2 5z',
  back: 'M9 14l-5-5 5-5M4 9h10a6 6 0 0 1 0 12h-3', tag: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01', food: 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 4-3 7h3zM17 10v11', phone: 'M7 3h10v18H7zM11 18h2', plane: 'M3 13l18-9-7 17-3-7z', heart: 'M12 20C5 15 3 11.5 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 11.5 19 15 12 20z',
  sliders: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', next: 'M9 5l7 7-7 7', prev: 'M15 5l-7 7 7 7', more: 'M12 5h.01M12 12h.01M12 19h.01', tick: 'M7.5 12.5l3 3 6-6.5', close: 'M6 6l12 12M18 6L6 18'
};
export const PICKS = ['tag', 'food', 'heart', 'plane', 'phone', 'gift', 'home', 'car', 'star', 'gym', 'bag', 'work', 'bill', 'uni', 'cart', 'apps'];
export const COLORS = ['#F2B94B', '#7FD1FF', '#F08BC0', '#A5D66B', '#C9A2FF', '#FF9F7A', '#5FD9C0', '#B6C2FF'];

const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] !== undefined) el.setAttribute(k, attrs[k]);
  el.append(...kids.filter(k => k !== null && k !== undefined));
  return el;
}
export function icon(name, color, size = 20, weight) {
  const heavy = name === 'dots' || name === 'more' ? 2.8 : 1.8;
  return svg('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color || 'currentColor', 'stroke-width': weight || heavy, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] || ICONS.tag }));
}
