/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export for GitHub Pages / Vercel static
  // Remove this line if you need server-side features
  // output: 'export',

  // Headers for FFmpeg.wasm - only apply to mask-editor route
  // Removed global COEP/COOP headers that were blocking iframe loading
  async headers() {
    return [
      {
        // Only apply restrictive headers to mask editor route
        source: '/mask-editor/:path*',
        headers: [
          { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
    ];
  },

  // WebAssembly support for FFmpeg
  webpack: (config, { isServer }) => {
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
    };

    // Handle .wasm files
    config.module.rules.push({
      test: /\.wasm$/,
      type: 'webassembly/async',
    });

    return config;
  },

  // Image optimization
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
};

module.exports = nextConfig;
