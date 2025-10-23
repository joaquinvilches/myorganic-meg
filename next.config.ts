import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone', // ← CAMBIO: Modo servidor optimizado para VPS
  
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 
          process.env.NODE_ENV === 'development'
            ? 'http://localhost:3001/api/:path*'
            : 'http://localhost:3001/api/:path*'
      }
    ];
  },

  compress: true,
  poweredByHeader: false,

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }
        ]
      }
    ];
  }
};

export default nextConfig;

