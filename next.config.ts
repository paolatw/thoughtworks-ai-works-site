import type { NextConfig } from 'next';
import path from 'path';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_CONVERSATION_API_URL: 'https://ai-works-conversation-api-6fz33jsmwa-uc.a.run.app',
  },
  output: 'export',
  eslint: { ignoreDuringBuilds: true },
  skipTrailingSlashRedirect: true,
  trailingSlash: false,
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
  // Pin the workspace root to this project so Next.js doesn't infer a parent
  // directory when multiple lockfiles are present on the machine.
  outputFileTracingRoot: path.join(__dirname),
  images: {
    unoptimized: true,
  },
};


export default nextConfig;
