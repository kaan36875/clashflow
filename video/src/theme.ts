import { loadFont } from '@remotion/google-fonts/Inter';

export const { fontFamily } = loadFont('normal', {
  weights: ['400', '500', '600', '700', '800'],
  subsets: ['latin', 'latin-ext'],
});

export const C = {
  navy: '#172B4D',
  blue: '#2684FF',
  sky: '#E9F2FF',
  slate: '#8993A4',
  red: '#E5493A',
  white: '#FFFFFF',
  ink: '#0A1630',
} as const;

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const sec = (s: number): number => Math.round(s * FPS);

/** Headline text style: Inter 800, tight tracking. */
export const headline = (size: number): React.CSSProperties => ({
  fontFamily,
  fontWeight: 800,
  fontSize: size,
  letterSpacing: '-0.045em',
  lineHeight: 1.02,
  color: C.white,
});
