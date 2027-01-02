/** @type {import('next').NextConfig} */
const nextConfig = {
  // Standalone static page in public/hands (hand-tracked glass shapes).
  async redirects() {
    return [{ source: '/hands', destination: '/hands/index.html', permanent: false }];
  },
};
export default nextConfig;
