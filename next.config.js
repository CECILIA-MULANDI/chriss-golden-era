/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    // Serve the untouched static invite at the site root, URL stays "/".
    return {
      beforeFiles: [{ source: '/', destination: '/invite.html' }],
    };
  },
};

module.exports = nextConfig;
