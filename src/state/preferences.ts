const PREFS_KEY = 'cozy-room:prefs:v1';

export type QualityPreset = 'high' | 'balanced' | 'performance';
export type MotionMode = 'auto' | 'reduce' | 'full';
export type ColorPickerMode = 'palette' | 'custom';
export type SnapMode = 'grid' | 'free';

export interface AppPreferences {
  quality: QualityPreset;
  shadows: boolean;
  soundVolume: number; // 0..100
  sensitivity: number; // 50..150
  motion: MotionMode;
  defaultGrid: boolean;
  colorPicker: ColorPickerMode;
  snapMode: SnapMode;
}

export function defaultPreferences(): AppPreferences {
  return {
    quality: 'high',
    shadows: true,
    soundVolume: 100,
    sensitivity: 100,
    motion: 'auto',
    defaultGrid: true,
    colorPicker: 'palette',
    snapMode: 'grid',
  };
}

export function loadPreferences(): AppPreferences {
  const base = defaultPreferences();
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return {
      quality: parsed.quality === 'high' || parsed.quality === 'balanced' || parsed.quality === 'performance' ? parsed.quality : base.quality,
      shadows: typeof parsed.shadows === 'boolean' ? parsed.shadows : base.shadows,
      soundVolume: typeof parsed.soundVolume === 'number' && Number.isFinite(parsed.soundVolume)
        ? Math.max(0, Math.min(100, Math.round(parsed.soundVolume)))
        : base.soundVolume,
      sensitivity: typeof parsed.sensitivity === 'number' && Number.isFinite(parsed.sensitivity)
        ? Math.max(50, Math.min(150, Math.round(parsed.sensitivity)))
        : base.sensitivity,
      motion: parsed.motion === 'auto' || parsed.motion === 'reduce' || parsed.motion === 'full' ? parsed.motion : base.motion,
      defaultGrid: typeof parsed.defaultGrid === 'boolean' ? parsed.defaultGrid : base.defaultGrid,
      colorPicker: parsed.colorPicker === 'palette' || parsed.colorPicker === 'custom' ? parsed.colorPicker : base.colorPicker,
      snapMode: parsed.snapMode === 'grid' || parsed.snapMode === 'free' ? parsed.snapMode : base.snapMode,
    };
  } catch {
    return base;
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private-mode failures.
  }
}
