import { useEffect, useState } from 'react';
import { Check, Search, Sparkles } from 'lucide-react';
import { Modal } from '../components';
import { AudioFeaturesReader } from './audio';
import { VISUALIZER_FAMILIES, VISUALIZER_PRESETS } from './catalog';
import { GpuVisualizer } from './gpu';
import { VisualizerRenderer } from './renderer';

const previews = new Map<string, string>();
const featured = ['iris', 'ribbons', 'tunnel', 'current', 'garden', 'aurora'];
const rank = (id: string) => {
  const index = featured.indexOf(id);
  return index < 0 ? featured.length : index;
};
const presets = [...VISUALIZER_PRESETS].sort((a, b) => rank(a.id) - rank(b.id));

/** One disposable renderer generates accurate thumbnails, never a grid of live contexts. */
function* renderPreviews() {
  if (previews.size === presets.length) return;
  let canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 210;
  const gpu = GpuVisualizer.create(canvas);
  if (!gpu) {
    canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 210;
  }
  const ctx = gpu ? null : canvas.getContext('2d');
  const f = new AudioFeaturesReader().features;
  f.rawRms = 0.16;
  f.sustain = 0.5;
  f.bassSlow = 0.4;
  f.midSlow = 0.35;
  f.trebleSlow = 0.2;
  f.centroid = 0.4;
  f.bass = 0.48;
  f.mid = 0.36;
  f.treble = 0.24;
  f.energy = 0.5;
  for (let i = 0; i < 64; i++) f.bands[i] = (0.3 + 0.25 * Math.sin(i * 0.38) ** 2) * (1 - i / 100);
  for (let i = 0; i < 1024; i++) f.wave[i] = Math.sin(i * 0.05) * 0.3 + Math.sin(i * 0.13) * 0.12;
  try {
    gpu?.resize(360, 210);
    for (const preset of presets) {
      if (previews.has(preset.id)) continue;
      if (gpu) {
        gpu.setPreset(preset, true);
        gpu.draw(0, f, true);
      } else if (ctx)
        new VisualizerRenderer(ctx, preset, 'balanced').draw(360, 210, 0, f, true, true, '#75cabb');
      previews.set(preset.id, canvas.toDataURL('image/webp', 0.85));
      yield;
    }
  } finally {
    gpu?.dispose(true);
  }
}

export function PresetGallery({
  current,
  select,
  close,
}: {
  current: string;
  select: (id: string) => void;
  close: () => void;
}) {
  const [family, setFamily] = useState('all');
  const [query, setQuery] = useState('');
  const [rendered, setRendered] = useState(previews.size);
  useEffect(() => {
    // Yield between thumbnails so opening the gallery doesn't block playback controls.
    const job = renderPreviews();
    const draw = () => {
      if (!job.next().done) {
        setRendered(previews.size);
        frame = requestAnimationFrame(draw);
      }
    };
    let frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      job.return();
    };
  }, []);
  const matches = presets.filter(
    (p) =>
      (family === 'all' || p.family === family) &&
      `${p.name} ${p.description}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Modal title="Atmospheres" close={close} wide>
      <div className="preset-gallery">
        <div className="gallery-tools">
          <label className="gallery-search">
            <Search size={16} />
            <input
              aria-label="Search visualizers"
              placeholder={`Search ${presets.length} visualizers…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            aria-label="Visualizer collection"
            value={family}
            onChange={(e) => setFamily(e.target.value)}
          >
            <option value="all">All collections</option>
            {VISUALIZER_FAMILIES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <div className="preset-grid" aria-busy={rendered < presets.length}>
          {matches.map((p) => (
            <button
              key={p.id}
              className={`preset-card ${current === p.id ? 'selected' : ''}`}
              aria-pressed={current === p.id}
              onClick={() => {
                select(p.id);
                close();
              }}
            >
              <div className="preset-preview">
                {previews.has(p.id) && <img src={previews.get(p.id)} alt="" />}
                {current === p.id && (
                  <span className="preset-selected">
                    <Check size={12} />
                    Selected
                  </span>
                )}
              </div>
              <div className="preset-copy">
                <strong>{p.name}</strong>
                <span>{p.description}</span>
              </div>
            </button>
          ))}
        </div>
        {!matches.length && (
          <div className="empty-filter">
            <Sparkles />
            <h3>No atmospheres found</h3>
            <p>Try another name or collection.</p>
            <button
              onClick={() => {
                setFamily('all');
                setQuery('');
              }}
            >
              Clear filters
            </button>
          </div>
        )}
        <p className="gallery-footnote">
          Previews use a sample signal. Choose a scene to see it respond to your music.
        </p>
      </div>
    </Modal>
  );
}
