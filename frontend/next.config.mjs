/** @type {import('next').NextConfig} */

// 로컬: http://localhost:8000
// Railway: NEXT_PUBLIC_API_URL 환경변수로 주입
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const nextConfig = {
  // Docker standalone 빌드 활성화
  output: process.env.NODE_ENV === 'production' ? 'standalone' : undefined,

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
