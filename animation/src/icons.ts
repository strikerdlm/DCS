const paths: Record<string, string> = {
  atlas:
    '<ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-30 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(30 12 12)"/><circle cx="12" cy="12" r="1.5"/>',
  waveform: '<path d="M2 13h4l3-7 4 13 3-10 2 4h4"/>',
  book: '<path d="M3 5c3-1 6-.8 9 1 3-1.8 6-2 9-1v14c-3-1-6-.8-9 1-3-1.8-6-2-9-1zM12 6v14"/>',
  sliders:
    '<path d="M3 7h5m4 0h9M3 17h9m4 0h5"/><circle cx="10" cy="7" r="2"/><circle cx="14" cy="17" r="2"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  play: '<path d="m8 4 12 8-12 8z" fill="currentColor" stroke="none"/>',
  pause:
    '<path d="M7 5h3v14H7zm7 0h3v14h-3z" fill="currentColor" stroke="none"/>',
  expand: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  layers: '<path d="m2 8 10-5 10 5-10 5zm1 4 9 5 9-5M3 16l9 5 9-5"/>',
  cube: '<path d="m3 7 9-5 9 5v10l-9 5-9-5zm0 0 9 5 9-5m-9 5v10"/>',
  plate:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m4 17 6-6 4 3 3-3 4 5"/><circle cx="16.5" cy="8" r="1"/>',
  mountain: '<path d="m2 19 8-14 5 8 2-3 5 9zm5-9 3 2 2-2"/>',
  gauge:
    '<path d="M3 17a9 9 0 1 1 18 0m-9-3 5-6M3 17h3m12 0h3"/><circle cx="12" cy="15" r="1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1 7M3 4v6h6"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  out: '<path d="M13 4h7v7m0-7L10 14m-2-9H4v15h15v-4"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1m-10 3h8"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
};
export const icon = (name: string, size = 18) =>
  '<svg class="icon" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  paths[name] +
  "</svg>";
export const logo =
  '<svg width="33" height="32" viewBox="0 0 37 33" fill="none" aria-hidden="true"><g stroke="currentColor" stroke-width="2.45" stroke-linecap="round" stroke-linejoin="round"><path d="m3 23 12-18q2-3 4 0l14 18"/><path d="m3 23 10-5q3-1.5 6 0l14 5M3 27l10-5q3-1.5 6 0l14 5M3 31l10-5q3-1.5 6 0l14 5"/></g></svg>';
