'use client'
import Link from 'next/link'
import { LogOut, Plus, Truck, MapPin, Car, Users } from 'lucide-react'
import DeliveryCard from './DeliveryCard'
import type { DeliveryItem, DashboardStats } from '@/types'

interface Props {
  stats: DashboardStats
  deliveries: DeliveryItem[]
  activeId?: string
  loading?: boolean
  onCardClick: (id: string) => void
  onAddClick: () => void
  onLogout: () => void
}

export default function Sidebar({ stats, deliveries, activeId, loading, onCardClick, onAddClick, onLogout }: Props) {
  return (
    <aside className="w-[320px] shrink-0 flex flex-col h-screen bg-white border-r border-gray-100">
      {/* 헤더 */}
      <div className="px-6 pt-7 pb-5 border-b border-gray-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-500 flex items-center justify-center">
              <Truck size={16} className="text-white" />
            </div>
            <div>
              <h1 className="text-[16px] font-bold text-gray-800 leading-none">배송 대시보드</h1>
              <p className="text-[11px] text-gray-400 mt-0.5">실시간 배송 현황</p>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>

      {/* 통계 */}
      <div className="px-6 pt-5 pb-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[13px] font-bold text-gray-700">배송현황</h2>
          <div className="flex gap-1.5">
            <button
              onClick={onAddClick}
              className="w-7 h-7 rounded-lg bg-brand-500 hover:bg-brand-600 flex items-center justify-center transition-colors"
            >
              <Plus size={14} className="text-white" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-brand-50 rounded-2xl p-4">
            <p className="text-[11px] font-semibold text-brand-500 mb-1">배송중</p>
            <p className="text-[28px] font-black text-brand-500 leading-none">{stats.delivering}</p>
          </div>
          <div className="bg-gray-50 rounded-2xl p-4">
            <p className="text-[11px] font-semibold text-gray-400 mb-1">완료</p>
            <p className="text-[28px] font-black text-gray-600 leading-none">{stats.completed}</p>
          </div>
        </div>
      </div>

      {/* 배송 목록 */}
      <div className="flex-1 overflow-y-auto scrollbar-hide px-6 pb-4 space-y-2.5">
        {loading ? (
          <>
            {[1, 2, 3].map(i => (
              <div key={i} className="bg-gray-50 rounded-2xl p-4 animate-pulse">
                <div className="h-3 bg-gray-200 rounded w-1/2 mb-2.5" />
                <div className="h-3 bg-gray-100 rounded w-3/4 mb-2" />
                <div className="h-3 bg-gray-100 rounded w-1/3" />
              </div>
            ))}
          </>
        ) : deliveries.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-52 text-center px-2">
            <div className="w-14 h-14 rounded-2xl bg-gray-50 flex items-center justify-center mb-3">
              <Truck size={26} className="text-gray-300" />
            </div>
            <p className="text-[14px] font-bold text-gray-500 mb-1">오늘 배차가 없습니다</p>
            <p className="text-[12px] text-gray-400 mb-4 leading-relaxed">배차를 생성하면<br />여기서 실시간으로 확인할 수 있어요</p>
            <button
              onClick={onAddClick}
              className="flex items-center gap-1.5 h-9 px-4 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-[13px] font-bold transition-colors"
            >
              <Plus size={14} /> 배차 생성하기
            </button>
          </div>
        ) : (
          deliveries.map(item => (
            <DeliveryCard
              key={item.id}
              item={item}
              isActive={item.id === activeId}
              onClick={() => onCardClick(item.id)}
            />
          ))
        )}
      </div>

      {/* 관리 메뉴 */}
      <div className="px-6 pb-3 border-t border-gray-100 pt-4">
        <p className="text-[11px] font-bold text-gray-400 mb-2">관리</p>
        <div className="space-y-1">
          {[
            { href: '/waypoints', icon: MapPin, label: '배송지 관리' },
            { href: '/vehicles',  icon: Car,    label: '차량 관리' },
            { href: '/drivers',   icon: Users,  label: '기사 관리' },
          ].map(({ href, icon: Icon, label }) => (
            <Link key={href} href={href}
              className="flex items-center gap-2 h-9 px-3 rounded-xl text-sm text-gray-500 hover:bg-gray-50 hover:text-brand-600 font-semibold transition-colors">
              <Icon size={14} className="text-gray-400" />{label}
            </Link>
          ))}
        </div>
      </div>

      {/* 하단 버튼 */}
      <div className="px-6 py-4 border-t border-gray-100">
        <button
          onClick={onAddClick}
          className="w-full h-12 rounded-2xl bg-brand-500 hover:bg-brand-600 active:bg-brand-600 text-white text-[15px] font-bold transition-colors shadow-sm"
        >
          배송 등록
        </button>
      </div>
    </aside>
  )
}
