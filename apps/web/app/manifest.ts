import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TrailLink — Bandarban Trekking Intelligence',
    short_name: 'TrailLink',
    description:
      'Bilingual (Bangla & English) offline-capable trekking intelligence, L4 access notices, routes, and para availability for Bandarban.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8faf9',
    theme_color: '#0f5132',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/icons/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };
}
