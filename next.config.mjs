/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    ],
  },
  // Use an IN-MEMORY webpack cache in dev — fast recompiles on navigation
  // (route switches no longer recompile from scratch), while avoiding the
  // Windows on-disk EPERM/.pack.gz corruption that a filesystem cache hit.
  webpack: (config, { dev }) => {
    if (dev) config.cache = { type: 'memory' }
    return config
  },
}

export default nextConfig
