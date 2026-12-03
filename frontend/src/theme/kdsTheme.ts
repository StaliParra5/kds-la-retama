// Tokens Semánticos de Diseño para La Retama KDS (Google Stitch: Culinary Operations Light)
// Reemplaza el tema legacy de MUI y provee constantes tipadas para la aplicación.
export const kdsThemeTokens = {
  colors: {
    primary: '#004ac6',
    primaryContainer: '#2563eb',
    secondary: '#006c49',
    secondaryContainer: '#6cf8bb',
    surface: '#faf8ff',
    surfaceContainer: '#eaedff',
    surfaceContainerLow: '#f2f3ff',
    surfaceContainerLowest: '#ffffff',
    onSurface: '#131b2e',
    onSurfaceVariant: '#434655',
    error: '#ba1a1a',
    errorContainer: '#ffdad6',
  },
  // Paleta de los gráficos de reportes (Recharts no lee las clases de Tailwind): reutiliza los tokens
  // del sistema para que el semáforo conserve su significado (verde cumple, ámbar advierte, rojo falla)
  chart: {
    serie: '#004ac6',
    serieSecundaria: '#2563eb',
    cumple: '#006c49',
    advertencia: '#784b00',
    incumple: '#ba1a1a',
    rejilla: '#c3c6d7',
    texto: '#434655',
  },
  typography: {
    fontHeadline: 'Plus Jakarta Sans, sans-serif',
    fontBody: 'Inter, sans-serif',
  },
} as const;
