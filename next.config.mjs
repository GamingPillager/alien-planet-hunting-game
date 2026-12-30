const isGithubPages = process.env.GITHUB_PAGES === 'true';

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['192.168.1.46'],
  output: 'export',
  basePath: isGithubPages ? '/alien-planet-hunting-game' : '',
  assetPrefix: isGithubPages ? '/alien-planet-hunting-game/' : undefined,
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
