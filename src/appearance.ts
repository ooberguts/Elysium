import type { CSSProperties } from 'react';

export type Theme = 'silver' | 'graphite';
export type ThemeColors = {
  surface: string;
  sidebar: string;
  accent: string;
  selection: string;
  status: string;
  notification: string;
};

export const DEFAULT_COLORS: ThemeColors = {
  surface: '',
  sidebar: '',
  accent: '',
  selection: '',
  status: '',
  notification: '',
};

export const themeSwatches: Record<Theme, ThemeColors> = {
  silver: {
    surface: '#fbfcfb',
    sidebar: '#edf2ef',
    accent: '#28796d',
    selection: '#e0efea',
    status: '#5d967f',
    notification: '#243b3a',
  },
  graphite: {
    surface: '#162224',
    sidebar: '#131f20',
    accent: '#83c9b2',
    selection: '#263f36',
    status: '#8abca6',
    notification: '#e3eee9',
  },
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
    selection: hexColor(settings.themeSelection),
    status: hexColor(settings.themeStatus),
    notification: hexColor(settings.themeNotification),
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

function contrastingColor(color: string, against: string[], toward: string) {
  const levels = against.map(luminance);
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
  if (!Object.values(colors).some(Boolean)) return {};

  const defaults = themeSwatches[theme];
  const dark = theme === 'graphite';
  const toward = dark ? '#ffffff' : '#000000';
  const surface = colors.surface ? mix(defaults.surface, colors.surface, 0.16) : defaults.surface;
  const sidebar = colors.sidebar ? mix(defaults.sidebar, colors.sidebar, 0.24) : defaults.sidebar;
  const subtle = colors.surface ? mix(surface, toward, 0.045) : dark ? '#1c2a2d' : '#f2f5f4';
  const accentChoice = colors.accent || defaults.accent;
  const selectionChoice = colors.selection || accentChoice;
  const text = dark ? '#e3eee9' : '#243b3a';
  const selection = contrastingColor(
    mix(surface, selectionChoice, colors.selection ? 0.5 : 0.13),
    [text],
    surface,
  );
  const sidebarSelection = contrastingColor(
    mix(sidebar, selectionChoice, colors.selection ? 0.5 : 0.15),
    [text],
    sidebar,
  );
  const backgrounds = [surface, sidebar, subtle, selection, sidebarSelection];
  const accent = contrastingColor(accentChoice, backgrounds, toward);
  const muted = contrastingColor(dark ? '#9aada7' : '#677a78', backgrounds, toward);
  const statusBackground = colors.status ? mix(surface, colors.status, 0.12) : surface;
  const status = colors.status
    ? contrastingColor(colors.status, [surface, sidebar, statusBackground], toward)
    : defaults.status;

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
    ...((colors.surface || colors.sidebar || colors.accent || colors.selection) && {
      '--sidebar': sidebar,
      '--sidebar-icon': muted,
      '--sidebar-selection': sidebarSelection,
      '--sidebar-selection-border': mix(sidebarSelection, accent, 0.17),
      '--sidebar-selected-text': accent,
      '--selection': selection,
      '--muted': muted,
      '--accent': accent,
    }),
    ...(colors.accent && {
      '--primary-fill': accent,
      '--primary-text': luminance(accent) > 0.179 ? '#000000' : '#ffffff',
      '--seek-color': accent,
      '--visual-color': accent,
    }),
    ...(colors.status && {
      '--green': status,
      '--green-bg': statusBackground,
      '--green-border': mix(statusBackground, status, 0.32),
    }),
    ...(colors.notification && {
      '--notification-fill': colors.notification,
      '--notification-text': luminance(colors.notification) > 0.179 ? '#000000' : '#ffffff',
    }),
  };
}
