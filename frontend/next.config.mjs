/** @type {import('next').NextConfig} */

// 로컬: http://localhost:8000
// Railway: API_URL 환경변수로 주입 (서버 런타임에서 읽힘)
const API_URL = process.env.API_URL || 'http://localhost:8000'

const nextConfig = {
  output: 'standalone',

  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${API_URL}/api/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${API_URL}/uploads/:path*`,
      },
    ]
  },
}

export default nextConfig
