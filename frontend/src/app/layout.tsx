import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Deliflow — 배송 대시보드',
  description: '중소 물류기업을 위한 AI 배차·배송 관리',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  )
}
