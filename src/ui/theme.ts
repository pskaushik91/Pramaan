import { createTheme } from '@mantine/core';

/** A restrained theme: one accent colour (indigo), Inter, generous spacing. */
export const theme = createTheme({
  primaryColor: 'indigo',
  primaryShade: { light: 6, dark: 5 },
  fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
  headings: { fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif', fontWeight: '650' },
  defaultRadius: 'md',
  components: {
    Button: { defaultProps: { radius: 'md' } },
    Paper: { defaultProps: { radius: 'lg' } },
  },
});

/** The spec's fixed highlight colours (SPEC §9.2). */
export const HIGHLIGHT = { false: '#FFC7CE', onlyInComparison: '#FFEB9C' } as const;
