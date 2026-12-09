import { useState } from 'react';
import {
  DEFAULT_COLORS,
  hexColor,
  themeSwatches,
  type Theme,
  type ThemeColors,
} from './appearance';
import './appearance.css';

const fields = [
  { key: 'surface', label: 'Window tint' },
  { key: 'sidebar', label: 'Navigation tint' },
  { key: 'accent', label: 'Accent' },
  { key: 'selection', label: 'Selected items' },
  { key: 'status', label: 'Connection status' },
  { key: 'notification', label: 'Notifications' },
] as const;

function ColorSetting({
  label,
  color,
  change,
}: {
  label: string;
  color: string;
  change: (color: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="appearance-color">
      <span>{label}</span>
      <div className="appearance-color-fields">
        <input
          type="color"
          aria-label={`${label} color picker`}
          value={color}
          onChange={(event) => {
            setDraft(null);
            change(event.target.value);
          }}
        />
        <input
          type="text"
          aria-label={`${label} hex code`}
          aria-invalid={draft !== null && !hexColor(draft)}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          value={draft ?? color}
          onChange={(event) => {
            const value = event.target.value;
            setDraft(value);
            const hex = hexColor(value);
            if (hex) change(hex);
          }}
          onBlur={() => setDraft(null)}
        />
      </div>
    </div>
  );
}

export function AppearanceColors({
  theme,
  colors,
  change,
}: {
  theme: Theme;
  colors: ThemeColors;
  change: (colors: ThemeColors) => void;
}) {
  return (
    <div className="appearance-colors">
      <div className="appearance-colors-heading">
        <h3>Custom theme</h3>
        <button
          className="small-button"
          disabled={!Object.values(colors).some(Boolean)}
          onClick={() => change(DEFAULT_COLORS)}
        >
          Reset colors
        </button>
      </div>
      <div className="appearance-colors-grid">
        {fields.map(({ key, label }) => (
          <ColorSetting
            key={key}
            label={label}
            color={colors[key] || themeSwatches[theme][key]}
            change={(color) => change({ ...colors, [key]: color })}
          />
        ))}
      </div>
    </div>
  );
}
