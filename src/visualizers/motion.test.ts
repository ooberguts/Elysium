import { expect, it } from 'vitest';
import { AudioFeaturesReader } from './audio';
import { MusicalMotion, ShowClock, SignalHistory } from './motion';
import { nextShowPreset } from './catalog';
const features = () =>
  Object.assign(new AudioFeaturesReader().features, {
    energy: 0.5,
    rms: 0.4,
    bassSlow: 0.5,
    midSlow: 0.4,
    trebleSlow: 0.2,
    centroid: 0.4,
    sustain: 0.5,
  });

it('integrates musical motion consistently at 30 and 60 fps, freezing silence and pause', () => {
  const a = new MusicalMotion(),
    b = new MusicalMotion(),
    f = features();
  for (let i = 0; i < 300; i++) a.update(1 / 30, f, true, false);
  for (let i = 0; i < 600; i++) b.update(1 / 60, f, true, false);
  expect(a.time).toBeCloseTo(b.time, 8);
  expect(a.morph).toBeCloseTo(b.morph, 8);
  const held = { ...a };
  a.update(0.1, f, false, false);
  a.update(0.1, f, true, true);
  a.update(0.1, { ...f, energy: 0 }, true, false);
  expect({ ...a }).toEqual(held);
});
it('waits for a fresh musical accent after its minimum dwell, never advancing in silence', () => {
  const clock = new ShowClock(),
    f = features();
  for (let i = 0; i < 470; i++) expect(clock.tick(0.1, f, true, false)).toBe(false);
  f.onsetId++;
  expect(clock.tick(0.1, f, true, false)).toBe(true);
  for (let i = 0; i < 900; i++)
    expect(clock.tick(0.1, { ...f, energy: 0 }, true, false)).toBe(false);
  expect(clock.elapsed).toBe(0);
  expect(clock.tick(0.1, f, true, true)).toBe(false);
});
it('gives ambient music a bounded dwell and keeps the show away from meters or recent scenes', () => {
  const clock = new ShowClock(),
    f = features();
  let changed = false;
  for (let i = 0; i < 810 && !changed; i++) changed = clock.tick(0.1, f, true, false);
  expect(changed).toBe(true);
  for (let i = 0; i < 100; i++) {
    const scene = nextShowPreset('current', 'garden', () => i / 100);
    expect(scene.family).not.toBe('essentials');
    expect(['current', 'garden']).not.toContain(scene.id);
  }
});

it.each([30, 60])('carries a kick across two seconds of history at %i fps', (fps) => {
  const trace = new SignalHistory();
  const f = features();
  const buffer = trace.samples;
  trace.update(1 / fps, { ...f, beat: 1, bassHit: 1 });
  expect(buffer[0]).toBeGreaterThan(80);
  expect(buffer[1]).toBe(0);
  expect(buffer[3]).toBe(255);
  trace.update(0, f);
  expect(buffer[3]).toBe(255);
  for (let i = 0; i < fps; i++) trace.update(1 / fps, f);
  expect(buffer[3]).toBe(0);
  expect(buffer[60 * 4 + 3]).toBe(255);
  for (let i = 0; i < fps; i++) trace.update(1 / fps, f);
  expect(buffer.includes(255)).toBe(false);
  trace.update(1 / fps, f); // Flush the interpolated tail of the last sample.
  expect(buffer.every((v) => v === 0)).toBe(true);
  expect(buffer).toBe(trace.samples);
});
