import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ImageStyle, StyleSheet, TextStyle, useColorScheme, ViewStyle } from 'react-native';
import { Urgency } from '../dtc/dtcDatabase';

export type Scheme = 'light' | 'dark';
export type ThemeMode = 'system' | Scheme;

/**
 * Semantic colours. `ink` is a dark FILL (health card, nav bar, icon squares) and stays dark in both
 * schemes; `text` is the primary text colour and flips. Text on the lime accent is always `onLime`.
 */
export interface Palette {
  text: string;
  ink: string;
  onInk: string;
  onLime: string;
  paper: string;
  surface: string;
  raised: string;
  muted: string;
  line: string;
  lime: string;
  limeBusy: string;
  blue: string;
  orange: string;
  danger: string;
}

const light: Palette = {
  text: '#171915',
  ink: '#171915',
  onInk: '#fbfaf5',
  onLime: '#171915',
  paper: '#f2f0e8',
  surface: '#fbfaf5',
  raised: '#f3f1e9',
  muted: '#5d6056',
  line: '#deddd4',
  lime: '#d7ff45',
  limeBusy: '#e8ff91',
  blue: '#5c9eff',
  orange: '#ff9e58',
  danger: '#b9421a',
};

const dark: Palette = {
  text: '#f2f0e8',
  ink: '#2a2e25',
  onInk: '#fbfaf5',
  onLime: '#171915',
  paper: '#11130f',
  surface: '#1a1d17',
  raised: '#23271f',
  muted: '#9a9d92',
  line: '#2f332a',
  lime: '#d7ff45',
  limeBusy: '#e8ff91',
  blue: '#5c9eff',
  orange: '#ff9e58',
  danger: '#ff7a4d',
};

export const palettes: Record<Scheme, Palette> = { light, dark };

type UrgencyColors = { bg: string; fg: string; accent: string };

const urgencyLight: Record<Urgency, UrgencyColors> = {
  Critical: { bg: '#fee7de', fg: '#b9421a', accent: '#e9683a' },
  Moderate: { bg: 'rgba(255,158,88,0.16)', fg: '#9a4a0a', accent: '#ff9e58' },
  Low: { bg: '#e4ead8', fg: '#4a5a2c', accent: '#657642' },
  Informational: { bg: 'rgba(92,158,255,0.14)', fg: '#1f5fb8', accent: '#5c9eff' },
};

const urgencyDark: Record<Urgency, UrgencyColors> = {
  Critical: { bg: 'rgba(255,122,77,0.18)', fg: '#ff9470', accent: '#ff7a4d' },
  Moderate: { bg: 'rgba(255,158,88,0.18)', fg: '#ffb070', accent: '#ff9e58' },
  Low: { bg: 'rgba(150,180,100,0.18)', fg: '#b3cf84', accent: '#9bbd68' },
  Informational: { bg: 'rgba(92,158,255,0.18)', fg: '#86b8ff', accent: '#5c9eff' },
};

const shadowFor = (s: Scheme) =>
  ({ boxShadow: s === 'dark' ? '0 18px 50px rgba(0,0,0,0.35)' : '0 18px 50px rgba(24,26,22,0.08)' }) as const;

export const fonts = {
  ui: 'Manrope_500Medium',
  uiBold: 'Manrope_700Bold',
  mono: 'DMMono_500Medium',
};

export interface Theme {
  scheme: Scheme;
  colors: Palette;
  urgency: Record<Urgency, UrgencyColors>;
  shadow: ReturnType<typeof shadowFor>;
}

export function themeFor(scheme: Scheme): Theme {
  return {
    scheme,
    colors: palettes[scheme],
    urgency: scheme === 'dark' ? urgencyDark : urgencyLight,
    shadow: shadowFor(scheme),
  };
}

/** The scheme to draw: an explicit choice wins; "system" follows the phone. */
export function resolveScheme(mode: ThemeMode, system: Scheme | null | undefined): Scheme {
  return mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
}

const KEY = 'obd.theme';

interface Ctx extends Theme {
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
}

const ThemeContext = createContext<Ctx>({ ...themeFor('light'), mode: 'system', setMode: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === 'light' || v === 'dark' || v === 'system') setModeState(v);
      })
      .catch(() => {});
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    AsyncStorage.setItem(KEY, m).catch(() => {});
  }, []);

  const scheme = resolveScheme(mode, system);
  const value = useMemo<Ctx>(() => ({ ...themeFor(scheme), mode, setMode }), [scheme, mode, setMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

/**
 * Themed StyleSheet: `const useStyles = makeStyles((t) => ({ box: { backgroundColor: t.colors.surface } }))`,
 * then `const styles = useStyles()` inside the component. Rebuilt only when the scheme changes.
 */
export function makeStyles<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(build: (t: Theme) => T) {
  return function useStyles(): T {
    const { scheme } = useTheme();
    return useMemo(() => StyleSheet.create(build(themeFor(scheme))), [scheme]);
  };
}
