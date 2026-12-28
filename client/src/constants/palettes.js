export const DEFAULT_PALETTE_ID = 'pine';

export const BRAND_PALETTES = [
  {
    id: 'pine',
    name: 'Deep Pine',
    tagline: 'Calm pine-green on warm neutral stone & charcoal',
    isDefault: true,
    dark: {
      bg: '#0E0F0E',
      surface: '#141615',
      fg: '#F3F4F2',
      accent: '#2F7D63',
      accentText: '#6BBFA1',
      accentContrast: '#FFFFFF',
    },
    light: {
      bg: '#F6F6F4',
      surface: '#FFFFFF',
      fg: '#161816',
      accent: '#2B725B',
      accentText: '#235E4A',
      accentContrast: '#FFFFFF',
    },
  },
  {
    id: 'brass',
    name: 'Warm Brass',
    tagline: 'Muted champagne gold paired with warm charcoal & cream',
    isDefault: false,
    dark: {
      bg: '#0F0E0C',
      surface: '#161512',
      fg: '#F5F2EB',
      accent: '#D4A853',
      accentText: '#E2BE74',
      accentContrast: '#141310',
    },
    light: {
      bg: '#F7F6F2',
      surface: '#FFFFFF',
      fg: '#1A1814',
      accent: '#8C6214',
      accentText: '#7D5710',
      accentContrast: '#FFFFFF',
    },
  },
  {
    id: 'teal',
    name: 'Mineral Teal',
    tagline: 'Restrained petrol-teal built for long coding sessions',
    isDefault: false,
    dark: {
      bg: '#0D0F10',
      surface: '#141618',
      fg: '#F2F4F5',
      accent: '#1E737D',
      accentText: '#62B6C0',
      accentContrast: '#FFFFFF',
    },
    light: {
      bg: '#F5F7F7',
      surface: '#FFFFFF',
      fg: '#14181A',
      accent: '#1B6871',
      accentText: '#16565E',
      accentContrast: '#FFFFFF',
    },
  },
  {
    id: 'mono',
    name: 'Ink & Paper',
    tagline: 'High-contrast monochrome restraint with zero hue noise',
    isDefault: false,
    dark: {
      bg: '#0C0C0C',
      surface: '#141414',
      fg: '#F5F5F5',
      accent: '#EDEDED',
      accentText: '#F5F5F5',
      accentContrast: '#111111',
    },
    light: {
      bg: '#F5F5F5',
      surface: '#FFFFFF',
      fg: '#141414',
      accent: '#1A1A1A',
      accentText: '#141414',
      accentContrast: '#FFFFFF',
    },
  },
];

export const VALID_PALETTE_IDS = BRAND_PALETTES.map((p) => p.id);

export function normalizePaletteId(value) {
  if (typeof value === 'string' && VALID_PALETTE_IDS.includes(value)) {
    return value;
  }
  return DEFAULT_PALETTE_ID;
}
