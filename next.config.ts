import type { NextConfig } from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  output: 'export',
  basePath: '/ai/works/ai-expert',
  assetPrefix: '/ai/works/ai-expert',
  // Pin the workspace root to this project so Next.js doesn't infer a parent
  // directory when multiple lockfiles are present on the machine.
  outputFileTracingRoot: path.join(__dirname),
  images: {
    unoptimized: true,
  },
};


export default nextConfig;
