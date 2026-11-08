/** @type {import('next').NextConfig} */
const nextConfig = {
  // node:sqlite ist ein eingebautes Node-Modul und darf nicht gebündelt werden.
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = [...(config.externals || []), { 'node:sqlite': 'commonjs node:sqlite' }];
    }
    return config;
  },
  experimental: {
    serverActions: { bodySizeLimit: '2mb' },
  },
};
export default nextConfig;
