import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './auth/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './explore/**/*.{ts,tsx}',
    './i18n/**/*.{ts,tsx}',
    './map/**/*.{ts,tsx}',
    './notices/**/*.{ts,tsx}',
    './offline/**/*.{ts,tsx}',
    './posts/**/*.{ts,tsx}',
    './providers/**/*.{ts,tsx}',
    './routes/**/*.{ts,tsx}',
    './voting/**/*.{ts,tsx}',
    './admin/**/*.{ts,tsx}',
    '../../design/tokens.ts',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Noto Sans Bengali', 'system-ui', '-apple-system', 'sans-serif'],
        bengali: ['Noto Sans Bengali', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
