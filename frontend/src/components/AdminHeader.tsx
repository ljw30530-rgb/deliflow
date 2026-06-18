'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Truck, LogOut, LayoutDashboard, MapPin, Car, Users, Route } from 'lucide-react'

const NAV = [
  { href: '/dashboard', label: '대시보드',  icon: LayoutDashboard },
  { href: '/dispatch',  label: '배차 생성', icon: Route },
  { href: '/waypoints', label: '배송지',    icon: MapPin },
  { href: '/vehicles',  label: '차량',      icon: Car },
  { href: '/drivers',   label: '기사',      icon: Users },
]

export default function AdminHeader() {
  const pathname = usePathname()
  const router = useRouter()

  function logout() {
    localStorage.removeItem('token')
    router.push('/login')
  }

  return (
    <header className="bg-white border-b border-gray-100 sticky top-0 z-20">
      <div className="max-w-6xl mx-auto px-6 h-14 flex items-center gap-6">
        {/* 로고 */}
        <Link href="/dashboard" className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-brand-500 flex items-center justify-center">
            <Truck size={14} className="text-white" />
          </div>
          <span className="text-[15px] font-black text-gray-800">Deliflow</span>
        </Link>

        {/* 네비게이션 */}
        <nav className="flex items-center gap-1 flex-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
            return (
              <Link key={href} href={href}
                className={`flex items-center gap-1.5 px-3 h-8 rounded-lg text-sm font-semibold transition-colors
                  ${active ? 'bg-brand-50 text-brand-600' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'}`}>
                <Icon size={14} />
                {label}
              </Link>
            )
          })}
        </nav>

        {/* 로그아웃 */}
        <button onClick={logout}
          className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-600 transition-colors">
          <LogOut size={15} />
          로그아웃
        </button>
      </div>
    </header>
  )
}
