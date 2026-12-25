import path from 'node:path'
import type { NextConfig } from 'next'

// Le .env est à la racine du monorepo ; sans effet sur les variables déjà définies (build Docker)
try {
  process.loadEnvFile(path.join(__dirname, '../../.env'))
} catch {}

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://app.padelja.qwetle.fr'
/** Routes de l'app : un ancien lien ou QR code vers le domaine du site part vers l'app (même liste que src/shims/expo-router.tsx). */
const APP_SEGMENTS =
  'a|affiche|animation|animations|arbitres|auth|balles|bilan|c|caisse|circuits|classement|club-nouveau|club|compte|connexion|convocations|ecrans|espace-club|import|inscription|installer|invitation|jour-j|ligue|ligues|mes-tournois|podium|score|t|tournoi-nouveau|tournoi|tv|verification|widget'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Mêmes en-têtes de sécurité que l'app (deploy/app/security-headers.conf)
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        {
          key: 'Content-Security-Policy',
          value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
        },
      ],
    },
  ],
  agentRules: false,
  // Une seule page 404, prête d'avance : src/app/global-not-found.tsx
  experimental: { agentUpgrade: false, globalNotFound: true },
  // Dev derrière Caddy sur https://padelja.localhost
  allowedDevOrigins: ['padelja.localhost'],
  // Image Docker légère : serveur Node autonome (voir deploy/site/Dockerfile)
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  // Design system et pages en React Native, rendus sur le web par react-native-web
  // Icônes Lucide : lucide-react-native dessine en SVG via react-native-svg
  transpilePackages: [
    '@padelja/design-system',
    '@padelja/api-client',
    'react-native-web',
    'react-native-svg',
    'lucide-react-native',
  ],
  // Français sans préfixe : /tarifs est servi par /fr/tarifs (src/app/[locale])
  rewrites: async () => ({
    beforeFiles: [
      { source: '/', destination: '/fr' },
      { source: '/:path((?!(?:fr|en|es|_next)(?:/|$)|.*\\.).*)', destination: '/fr/:path' },
    ],
    afterFiles: [],
    fallback: [],
  }),
  redirects: async () => [
    { source: '/fr/:path*', destination: '/:path*', permanent: true },
    {
      source: `/:segment(${APP_SEGMENTS})/:rest*`,
      destination: `${APP_URL}/:segment/:rest*`,
      permanent: false,
    },
    {
      source: `/:locale(en|es)/:segment(${APP_SEGMENTS})/:rest*`,
      destination: `${APP_URL}/:segment/:rest*`,
      permanent: false,
    },
    { source: '/clubs/:id', destination: `${APP_URL}/clubs/:id`, permanent: false },
  ],
  turbopack: {
    resolveAlias: {
      // react-native-web, plus les modules natifs qu'il n'a pas (src/shims/react-native.js)
      'react-native': './src/shims/react-native.js',
      // Registre des images de react-native-svg : celui de react-native-web (react-native n'est pas installé dans l'image Docker)
      '@react-native/assets-registry/registry': 'react-native-web/dist/modules/AssetRegistry',
      // Les écrans repris de l'app Expo : liens et paramètres d'URL servis par Next
      'expo-router': './src/shims/expo-router.tsx',
      'expo-router/head': './src/shims/head.tsx',
    },
    resolveExtensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'],
  },
}

export default nextConfig
