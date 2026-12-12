export const colors = {
  background: '#070b14',
  surface: '#101827',
  surfaceRaised: '#172236',
  border: '#24324a',
  text: '#eef4ff',
  textMuted: '#8a9bb8',
  accent: '#38e1ff',
  accentText: '#04121a',
  danger: '#ff6b7a',
  success: '#4ade80',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

export const radius = { sm: 8, md: 14, lg: 22, pill: 999 } as const;

export const typography = {
  title: { fontSize: 22, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  caption: { fontSize: 12, color: colors.textMuted },
};
