import { expect, it } from 'vitest';
import { DEFAULT_COLORS, readThemeColors, themeStyle } from './appearance';

function luminance(hex: string) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)!
    .map((pair) => {
      const value = parseInt(pair, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

it('restores valid theme colors and falls back for legacy or invalid values', () => {
  expect(readThemeColors({ theme: 'graphite' })).toEqual(DEFAULT_COLORS);
  expect(
    readThemeColors({
      themeSurface: '#C0FFEE',
      themeSidebar: '85a3c2',
      themeAccent: 'var(--accent)',
    }),
  ).toEqual({ surface: '#c0ffee', sidebar: '#85a3c2', accent: '' });
  expect(themeStyle('graphite', DEFAULT_COLORS)).toEqual({});
});

it.each([
  ['silver', '#ffffff', '#000000'],
  ['graphite', '#000000', '#ffffff'],
] as const)('keeps extreme custom colors readable in %s', (theme, accent, tint) => {
  const style = themeStyle(theme, { surface: tint, sidebar: tint, accent });
  expect(style['--accent']).not.toBe(accent);
  for (const token of ['--surface', '--subtle', '--sidebar', '--sidebar-selection'] as const) {
    expect(contrast(style['--accent'], style[token])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(style['--muted'], style[token])).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrast(style['--primary-fill'], style['--primary-text'])).toBeGreaterThanOrEqual(4.5);
});
