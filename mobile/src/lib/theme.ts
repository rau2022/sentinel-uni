// Tema "consola SOC en un CRT de fósforo": el MISMO de la web (frontend/shell/src/styles.css).
// Fósforo verde como base; severidad con ámbar (Alta), magenta (Crítica) y cian (Info).
export const colors = {
  bg: '#030806',
  panel: '#06120d',
  panel2: '#081a12',
  line: '#123a2b',
  lineHi: '#1d5c43',
  ink: '#c9f7dd',
  muted: '#6f9c84',
  accent: '#3dff94',      // fósforo
  accentDim: '#1f8f57',
  onAccent: '#030806',
  low: '#3dff94',
  med: '#e6f25a',
  high: '#ffb547',
  crit: '#ff3d71',
  info: '#3ddcff',
};

/** Fuentes (se cargan en src/app/_layout.tsx): IBM Plex Mono para todo, VT323 para marca y cifras. */
export const fonts = {
  mono: 'IBMPlexMono_400Regular',
  monoBold: 'IBMPlexMono_600SemiBold',
  crt: 'VT323_400Regular',
};

/** Resplandor de fósforo (sombra de color; en Android se ve como elevación suave). */
export const glow = (color = colors.accent) => ({
  shadowColor: color, shadowOpacity: 0.7, shadowRadius: 8, shadowOffset: { width: 0, height: 0 },
});

export const severityColor = (s: string) =>
  ({ Baja: colors.low, Media: colors.med, Alta: colors.high, 'Crítica': colors.crit, Info: colors.info } as Record<string, string>)[s] ?? colors.muted;

export const time = (iso: string) =>
  new Date(iso).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
