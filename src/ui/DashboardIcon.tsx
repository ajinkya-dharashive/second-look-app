import Svg, { Circle, Path } from 'react-native-svg';
import { LightColor } from '../dashboard/dashboardLights';
import { DASH_PATHS, DASH_STROKES } from './dashboardPaths';
import { Scheme, useTheme } from './theme';

type LightColors = Record<LightColor, { fg: string; bg: string }>;

const LIGHT: LightColors = {
  red: { fg: '#e9683a', bg: '#fee7de' },
  amber: { fg: '#d56b20', bg: 'rgba(255,158,88,0.18)' },
  green: { fg: '#657642', bg: '#e4ead8' },
  blue: { fg: '#367bdc', bg: 'rgba(92,158,255,0.14)' },
};

const DARK: LightColors = {
  red: { fg: '#ff9470', bg: 'rgba(255,122,77,0.18)' },
  amber: { fg: '#ffb070', bg: 'rgba(255,158,88,0.18)' },
  green: { fg: '#b3cf84', bg: 'rgba(150,180,100,0.18)' },
  blue: { fg: '#86b8ff', bg: 'rgba(92,158,255,0.18)' },
};

export const lightColors = (scheme: Scheme): LightColors => (scheme === 'dark' ? DARK : LIGHT);

export const useLightColors = (): LightColors => lightColors(useTheme().scheme);

/**
 * Dashboard warning symbols, drawn from Material Design Icons (Apache-2.0). They follow the shapes
 * used on real instrument clusters, but exact symbols still differ a little between manufacturers.
 */
export function DashboardIcon({ id, size = 28, color }: { id: string; size?: number; color: string }) {
  const d = DASH_PATHS[id];
  const line = DASH_STROKES[id];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {line ? (
        <Path d={line} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      ) : d ? (
        <Path d={d} fill={color} />
      ) : <Circle cx="12" cy="12" r="8" fill="none" stroke={color} strokeWidth={1.7} />}
    </Svg>
  );
}
