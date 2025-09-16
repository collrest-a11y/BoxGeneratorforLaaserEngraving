import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable experimental features for better performance
  experimental: {
    optimizeCss: true,
    optimizePackageImports: [
      '@radix-ui/react-label',
      '@radix-ui/react-slot',
      'lucide-react',
    ],
    turbo: {
      rules: {
        '*.svg': {
          loaders: ['@svgr/webpack'],
          as: '*.js',
        },
      },
    },
  },

  // Bundle optimization
  webpack: (config, { buildId, dev, isServer, defaultLoaders, webpack }) => {
    // Production optimizations
    if (!dev) {
      // Bundle analyzer (only in production builds with ANALYZE=true)
      if (process.env.ANALYZE === 'true') {
        const BundleAnalyzerPlugin = require('@next/bundle-analyzer')();
        config.plugins.push(new BundleAnalyzerPlugin());
      }

      // Optimize chunks
      config.optimization = {
        ...config.optimization,
        splitChunks: {
          chunks: 'all',
          cacheGroups: {
            // Vendor chunk for stable libraries
            vendor: {
              name: 'vendor',
              test: /[\\/]node_modules[\\/]/,
              chunks: 'all',
              priority: 10,
              enforce: true,
            },
            // UI components chunk
            ui: {
              name: 'ui-components',
              test: /[\\/]src[\\/]components[\\/]/,
              chunks: 'all',
              priority: 5,
              minChunks: 2,
            },
            // Utils and libraries chunk
            lib: {
              name: 'lib',
              test: /[\\/]src[\\/]lib[\\/]/,
              chunks: 'all',
              priority: 5,
              minChunks: 2,
            },
            // Three.js specific optimization
            three: {
              name: 'three',
              test: /[\\/]node_modules[\\/](three|@react-three)[\\/]/,
              chunks: 'all',
              priority: 15,
              enforce: true,
            },
            // React ecosystem
            react: {
              name: 'react-vendor',
              test: /[\\/]node_modules[\\/](react|react-dom|react-hook-form)[\\/]/,
              chunks: 'all',
              priority: 12,
              enforce: true,
            },
          },
        },
      };

      // Tree shaking optimizations
      config.resolve.alias = {
        ...config.resolve.alias,
        // Optimize lodash imports
        'lodash': 'lodash-es',
      };
    }

    // SVG optimization
    config.module.rules.push({
      test: /\.svg$/,
      use: ['@svgr/webpack'],
    });

    return config;
  },

  // Image optimization
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000, // 1 year
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },

  // Compression and caching
  compress: true,
  poweredByHeader: false,

  // Headers for performance
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY'
          },
        ],
      },
      {
        source: '/static/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/_next/static/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/api/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=300, s-maxage=300',
          },
        ],
      },
    ];
  },

  // Output optimization
  output: 'standalone',

  // Environment variables for performance monitoring
  env: {
    CUSTOM_KEY: 'performance-optimized',
  },
};

export default nextConfig;
