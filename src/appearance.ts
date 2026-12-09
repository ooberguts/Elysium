import type { CSSProperties } from 'react';

export type Theme = 'silver' | 'graphite';
export type ThemeColors = { surface: string; sidebar: string; accent: string };

export const DEFAULT_COLORS: ThemeColors = { surface: '', sidebar: '', accent: '' };

export const themeSwatches: Record<Theme, ThemeColors> = {
  silver: { surface: '#fbfcfb', sidebar: '#edf2ef', accent: '#28796d' },
  graphite: { surface: '#162224', sidebar: '#131f20', accent: '#83c9b2' },
};

export function hexColor(value = '') {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  return match ? `#${match[1].toLowerCase()}` : '';
}

export function readThemeColors(settings: Record<string, string>): ThemeColors {
  return {
    surface: hexColor(settings.themeSurface),
    sidebar: hexColor(settings.themeSidebar),
    accent: hexColor(settings.themeAccent),
  };
}

function rgb(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mix(base: string, tint: string, amount: number) {
  const channels = rgb(tint);
  const blended = rgb(base).map((value, index) =>
    Math.round(value + (channels[index] - value) * amount)
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${blended.join('')}`;
}

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function readableColor(color: string, backgrounds: string[], toward: string) {
  const levels = backgrounds.map(luminance);
  for (let step = 0; step < 20; step++) {
    const candidate = mix(color, toward, step / 20);
    const level = luminance(candidate);
    if (
      levels.every((base) => (Math.max(base, level) + 0.05) / (Math.min(base, level) + 0.05) >= 4.5)
    )
      return candidate;
  }
  return toward;
}

export function themeStyle(
  theme: Theme,
  colors: ThemeColors,
): CSSProperties & Record<`--${string}`, string> {
  if (!colors.surface && !colors.sidebar && !colors.accent) return {};

  const defaults = themeSwatches[theme];
  const dark = theme === 'graphite';
  const toward = dark ? '#ffffff' : '#000000';
  const surface = colors.surface ? mix(defaults.surface, colors.surface, 0.16) : defaults.surface;
  const sidebar = colors.sidebar ? mix(defaults.sidebar, colors.sidebar, 0.24) : defaults.sidebar;
  const subtle = colors.surface ? mix(surface, toward, 0.045) : dark ? '#1c2a2d' : '#f2f5f4';
  const accentChoice = colors.accent || defaults.accent;
  const selection = mix(surface, accentChoice, 0.13);
  const sidebarSelection = mix(sidebar, accentChoice, 0.15);
  const backgrounds = [surface, sidebar, subtle, selection, sidebarSelection];
  const accent = readableColor(accentChoice, backgrounds, toward);
  const muted = readableColor(dark ? '#9aada7' : '#677a78', backgrounds, toward);

  return {
    ...(colors.surface && {
      '--background': subtle,
      '--surface': surface,
      '--subtle': subtle,
      '--row': mix(surface, toward, 0.025),
      '--footer-top': surface,
      '--footer-bottom': subtle,
      '--control-top': surface,
      '--control-bottom': subtle,
      '--welcome-glow': mix(surface, colors.surface, 0.12),
    }),
    '--sidebar': sidebar,
    '--sidebar-icon': muted,
    '--sidebar-selection': sidebarSelection,
    '--sidebar-selection-border': mix(sidebarSelection, accent, 0.17),
    '--sidebar-selected-text': accent,
    '--selection': selection,
    '--muted': muted,
    '--accent': accent,
    ...(colors.accent && {
      '--primary-fill': accent,
      '--primary-text': luminance(accent) > 0.179 ? '#000000' : '#ffffff',
      '--seek-color': accent,
      '--visual-color': accent,
    }),
  };
}
