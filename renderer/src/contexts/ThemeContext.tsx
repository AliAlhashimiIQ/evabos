import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { flushSync } from 'react-dom';

export type Theme = 'dark' | 'light';

export interface DarkTonePreset {
  id: string;
  nameAr: string;
  nameEn: string;
  descAr: string;
  bgPrimary: string;
  bgSecondary: string;
  bgCard: string;
  bgInput: string;
  borderColor: string;
}

export const DARK_TONE_PRESETS: DarkTonePreset[] = [
  {
    id: 'graphite',
    nameAr: 'جرافيت (افتراضي)',
    nameEn: 'Graphite (Default)',
    descAr: 'رمادي محايد هادئ، تباين مريح لساعات العمل الطويلة',
    bgPrimary: '#121418',
    bgSecondary: '#171a1f',
    bgCard: '#1a1d23',
    bgInput: '#14161b',
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  {
    id: 'anti-glare-slate',
    nameAr: 'رمادي إردوازي (مضاد للانعكاس)',
    nameEn: 'Slate Anti-Glare',
    descAr: 'أفتح قليلاً، مناسب للشاشات اللامعة في المتاجر الساطعة',
    bgPrimary: '#1c2129',
    bgSecondary: '#171b22',
    bgCard: '#232933',
    bgInput: '#1a1f27',
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  {
    id: 'deep-navy',
    nameAr: 'كحلي عميق',
    nameEn: 'Deep Navy',
    descAr: 'كحلي داكن متوازن',
    bgPrimary: '#0f1522',
    bgSecondary: '#121a29',
    bgCard: '#18212f',
    bgInput: '#111827',
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  {
    id: 'oled-black',
    nameAr: 'أسود عميق (OLED)',
    nameEn: 'OLED Black',
    descAr: 'تباين أقصى لشاشات OLED',
    bgPrimary: '#000000',
    bgSecondary: '#0a0a0b',
    bgCard: '#121214',
    bgInput: '#0b0b0c',
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
];

/** `value` is the dark-theme tint; light theme derives a deeper shade automatically. */
export const ACCENT_COLOR_PRESETS = [
  { id: 'petrol', label: 'بترولي (وَصْل)', value: '#2a8c98' },
  { id: 'indigo', label: 'نيلي', value: '#6b7bff' },
  { id: 'emerald', label: 'زمردي', value: '#3cb878' },
  { id: 'cobalt', label: 'كوبالت', value: '#3d8bfd' },
  { id: 'violet', label: 'بنفسجي', value: '#9b7bf5' },
  { id: 'amber', label: 'عنبري', value: '#e0a43a' },
  { id: 'rose', label: 'وردي', value: '#ec6a8a' },
  { id: 'crimson', label: 'قرمزي', value: '#e35d5d' },
];

export const DEFAULT_DARK_TONE_ID = 'graphite';
export const DEFAULT_ACCENT_COLOR = '#2a8c98';
const THEME_MIGRATION_KEY = 'wasl_theme_v1';

function adjustHex(hex: string, percent: number): string {
  const cleanHex = hex.replace('#', '');
  if (cleanHex.length !== 6) return hex;
  const num = parseInt(cleanHex, 16);
  const amt = Math.round(2.55 * percent);
  const R = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + amt));
  const G = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amt));
  const B = Math.min(255, Math.max(0, (num & 0xff) + amt));
  return `#${(0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1)}`;
}

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  darkToneId: string;
  setDarkToneId: (presetId: string) => void;
  customDarkBg: string;
  setCustomDarkBg: (color: string) => void;
  resetDarkTheme: () => void;
  accentColor: string;
  setAccentColor: (color: string) => void;
  resetAccentColor: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
  children: ReactNode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>('dark');
  const [darkToneId, setDarkToneIdState] = useState<string>(DEFAULT_DARK_TONE_ID);
  const [customDarkBg, setCustomDarkBgState] = useState<string>('#121418');
  const [accentColor, setAccentColorState] = useState<string>(DEFAULT_ACCENT_COLOR);

  const applyAccentColor = (color: string) => {
    const root = document.documentElement.style;
    const props = ['--accent-primary', '--accent-strong', '--accent-soft', '--accent-glow'];
    if (color.toLowerCase() === DEFAULT_ACCENT_COLOR) {
      props.forEach((p) => root.removeProperty(p));
      return;
    }
    // Light paper needs a deeper shade of the same hue to keep text contrast.
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const base = isLight ? `color-mix(in srgb, ${color} 72%, #000)` : color;
    root.setProperty('--accent-primary', base);
    root.setProperty('--accent-strong', `color-mix(in srgb, ${base} 85%, ${isLight ? '#000' : '#fff'})`);
    root.setProperty('--accent-soft', `color-mix(in srgb, ${base} ${isLight ? 10 : 15}%, transparent)`);
    root.setProperty('--accent-glow', `color-mix(in srgb, ${base} 28%, transparent)`);
  };

  const applyDarkTone = (toneId: string, customBg?: string) => {
    // Only apply custom dark variables if in dark mode
    const currentTheme = document.documentElement.getAttribute('data-theme') || theme;
    if (currentTheme !== 'dark') return;

    if (toneId === 'custom' && customBg && customBg.startsWith('#') && customBg.length === 7) {
      document.documentElement.style.setProperty('--bg-primary', customBg);
      document.documentElement.style.setProperty('--bg-secondary', adjustHex(customBg, -8));
      document.documentElement.style.setProperty('--bg-tertiary', adjustHex(customBg, 6));
      document.documentElement.style.setProperty('--bg-card', adjustHex(customBg, 12));
      document.documentElement.style.setProperty('--bg-input', adjustHex(customBg, -4));
      document.documentElement.style.setProperty('--border-color', 'rgba(255, 255, 255, 0.16)');
      document.documentElement.style.setProperty('--border-light', 'rgba(255, 255, 255, 0.09)');
      return;
    }

    if (toneId === DEFAULT_DARK_TONE_ID || !DARK_TONE_PRESETS.some((p) => p.id === toneId)) {
      clearDarkCustomOverrides();
      return;
    }
    const preset = DARK_TONE_PRESETS.find((p) => p.id === toneId) || DARK_TONE_PRESETS[0];
    document.documentElement.style.setProperty('--bg-primary', preset.bgPrimary);
    document.documentElement.style.setProperty('--bg-secondary', preset.bgSecondary);
    document.documentElement.style.setProperty('--bg-tertiary', adjustHex(preset.bgPrimary, 5));
    document.documentElement.style.setProperty('--bg-card', preset.bgCard);
    document.documentElement.style.setProperty('--bg-input', preset.bgInput);
    document.documentElement.style.setProperty('--border-color', preset.borderColor);
    document.documentElement.style.setProperty('--border-light', 'rgba(255, 255, 255, 0.08)');
  };

  const clearDarkCustomOverrides = () => {
    document.documentElement.style.removeProperty('--bg-primary');
    document.documentElement.style.removeProperty('--bg-secondary');
    document.documentElement.style.removeProperty('--bg-tertiary');
    document.documentElement.style.removeProperty('--bg-card');
    document.documentElement.style.removeProperty('--bg-input');
    document.documentElement.style.removeProperty('--border-color');
    document.documentElement.style.removeProperty('--border-light');
  };

  // Load on mount
  useEffect(() => {
    // One-time move onto the Wasl palette; people can still pick another tone afterwards.
    if (!localStorage.getItem(THEME_MIGRATION_KEY)) {
      localStorage.removeItem('appDarkTone');
      localStorage.removeItem('appAccentColor');
      localStorage.setItem(THEME_MIGRATION_KEY, '1');
    }

    const savedTheme = (localStorage.getItem('appTheme') as Theme) || 'dark';
    setThemeState(savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);

    const savedTone = localStorage.getItem('appDarkTone') || DEFAULT_DARK_TONE_ID;
    setDarkToneIdState(savedTone);

    const savedCustomBg = localStorage.getItem('appCustomDarkBg') || '#121418';
    setCustomDarkBgState(savedCustomBg);

    if (savedTheme === 'dark') {
      applyDarkTone(savedTone, savedCustomBg);
    }

    const effectiveAccent = localStorage.getItem('appAccentColor') || DEFAULT_ACCENT_COLOR;
    setAccentColorState(effectiveAccent);
    applyAccentColor(effectiveAccent);
  }, []);

  const setTheme = (newTheme: Theme) => {
    const apply = () => {
      flushSync(() => setThemeState(newTheme));
      localStorage.setItem('appTheme', newTheme);
      document.documentElement.setAttribute('data-theme', newTheme);

      if (newTheme === 'dark') {
        applyDarkTone(darkToneId, customDarkBg);
      } else {
        clearDarkCustomOverrides();
      }
      applyAccentColor(accentColor);
    };

    // Cross-fade the whole window instead of flashing from dark to light.
    const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (doc.startViewTransition && !reduce) {
      doc.startViewTransition(apply);
    } else {
      apply();
    }
  };

  const setDarkToneId = (presetId: string) => {
    setDarkToneIdState(presetId);
    localStorage.setItem('appDarkTone', presetId);
    if (theme === 'dark') {
      applyDarkTone(presetId, customDarkBg);
    }
  };

  const setCustomDarkBg = (color: string) => {
    setCustomDarkBgState(color);
    setDarkToneIdState('custom');
    localStorage.setItem('appCustomDarkBg', color);
    localStorage.setItem('appDarkTone', 'custom');
    if (theme === 'dark') {
      applyDarkTone('custom', color);
    }
  };

  const resetDarkTheme = () => {
    setDarkToneIdState(DEFAULT_DARK_TONE_ID);
    localStorage.setItem('appDarkTone', DEFAULT_DARK_TONE_ID);
    localStorage.removeItem('appCustomDarkBg');
    if (theme === 'dark') {
      applyDarkTone(DEFAULT_DARK_TONE_ID);
    }
  };

  const setAccentColor = (newColor: string) => {
    setAccentColorState(newColor);
    localStorage.setItem('appAccentColor', newColor);
    applyAccentColor(newColor);
  };

  const resetAccentColor = () => {
    setAccentColorState(DEFAULT_ACCENT_COLOR);
    localStorage.removeItem('appAccentColor');
    applyAccentColor(DEFAULT_ACCENT_COLOR);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        darkToneId,
        setDarkToneId,
        customDarkBg,
        setCustomDarkBg,
        resetDarkTheme,
        accentColor,
        setAccentColor,
        resetAccentColor,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
