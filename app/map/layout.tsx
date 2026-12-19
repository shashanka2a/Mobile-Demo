import type { Metadata, Viewport } from 'next';
import '@arcgis/core/assets/esri/themes/dark/main.css';
import './map.css';

export const metadata: Metadata = {
  title: 'UtilityVision Field Map',
  description:
    'Interactive ArcGIS satellite field mapping PWA for UtilityVision solar & utility vegetation management.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'UV Map',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#121214',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function MapLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
