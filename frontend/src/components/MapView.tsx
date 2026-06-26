'use client'
import { Package, MapPin } from 'lucide-react'
import type { DeliveryItem } from '@/types'

// 서울 기준 좌표 → 맵 % 변환
const SEQ_BOX = { minLat: 37.45, maxLat: 37.62, minLng: 126.85, maxLng: 127.18 }

function toPercent(lat: number, lng: number) {
  const x = ((lng - SEQ_BOX.minLng) / (SEQ_BOX.maxLng - SEQ_BOX.minLng)) * 100
  const y = ((SEQ_BOX.maxLat - lat) / (SEQ_BOX.maxLat - SEQ_BOX.minLat)) * 100
  return { x: Math.max(5, Math.min(95, x)), y: Math.max(5, Math.min(90, y)) }
}

// 좌표 없는 경우 결정적 위치 (orderNumber 해시)
function fallbackPos(orderNumber: string) {
  let h = 0
  for (const c of orderNumber) h = (h * 31 + c.charCodeAt(0)) & 0xffffffff
  return { x: 20 + (Math.abs(h) % 60), y: 15 + (Math.abs(h >> 8) % 65) }
}

const markerColor: Record<string, string> = {
  delivering: 'bg-brand-500',
  waiting:    'bg-purple-500',
  completed:  'bg-emerald-500',
}

interface Props {
  deliveries: DeliveryItem[]
  activeId?: string
  loading?: boolean
  onMarkerClick?: (id: string) => void
}

export default function MapView({ deliveries, activeId, loading, onMarkerClick }: Props) {
  const active = deliveries.find(d => d.id === activeId)
  const isEmpty = !loading && deliveries.length === 0

  return (
    <div className="relative flex-1 map-grid overflow-hidden">
      {/* 빈 상태 오버레이 */}
      {isEmpty && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/60 backdrop-blur-sm z-10">
          <div className="text-center">
            <div className="w-16 h-16 rounded-2xl bg-white shadow-card flex items-center justify-center mx-auto mb-4">
              <MapPin size={28} className="text-gray-300" />
            </div>
            <p className="text-[15px] font-bold text-gray-500 mb-1">배차를 생성하면</p>
            <p className="text-[13px] text-gray-400">지도에 배송 경로가 표시됩니다</p>
          </div>
        </div>
      )}

      {/* 지역 레이블 */}
      {!isEmpty && (
        <div className="absolute top-6 right-8 bg-white/90 backdrop-blur rounded-xl px-4 py-2 shadow-card text-sm font-semibold text-gray-600">
          서울시 <span className="text-brand-500">배송 활성 지역</span>
        </div>
      )}

      {/* 배송지 마커 */}
      {deliveries.map(item => {
        const pos = (item.lat && item.lng)
          ? toPercent(item.lat, item.lng)
          : fallbackPos(item.orderNumber)
        const isActive = item.id === activeId

        return (
          <button
            key={item.id}
            onClick={() => onMarkerClick?.(item.id)}
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 group"
          >
            {/* 활성 마커 펄스 링 */}
            {isActive && (
              <span className={`absolute inset-0 rounded-full ${markerColor[item.status]} animate-pulse-ring`} />
            )}
            <div className={`
              relative flex items-center justify-center rounded-full text-white shadow-popup transition-all
              ${isActive ? 'w-12 h-12' : 'w-9 h-9 hover:scale-110'}
              ${markerColor[item.status] ?? 'bg-brand-500'}
            `}>
              <Package size={isActive ? 20 : 15} strokeWidth={2.2} />
            </div>
            {/* 호버 툴팁 */}
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-10">
              <div className="bg-white rounded-lg shadow-popup px-3 py-1.5 text-xs font-semibold text-gray-700 whitespace-nowrap border border-gray-100">
                {item.orderNumber}<br />
                <span className="font-normal text-gray-500">{item.recipient}</span>
              </div>
            </div>
          </button>
        )
      })}

      {/* 활성 배송 팝업 */}
      {active && (
        <div className="absolute top-6 left-6 bg-white rounded-2xl shadow-popup p-4 w-52 border border-brand-100">
          <div className="flex items-start gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-brand-500 flex items-center justify-center shrink-0">
              <Package size={18} className="text-white" />
            </div>
            <div>
              <p className="text-[11px] text-gray-400 font-medium">실시간 배송</p>
              <p className="text-[15px] font-bold text-gray-800">{active.orderNumber}</p>
            </div>
          </div>
          <div className="space-y-1.5 text-[13px]">
            <div className="flex justify-between">
              <span className="text-gray-400">수령인</span>
              <span className="font-semibold text-gray-700">{active.recipient}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">남은 거리</span>
              <span className="font-bold text-brand-500">{active.distanceKm.toFixed(1)}km</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">예상 도착</span>
              <span className="font-semibold text-gray-700">{active.timeWindow ?? active.time}</span>
            </div>
          </div>
        </div>
      )}

      {/* 범례 */}
      <div className="absolute bottom-6 left-6 bg-white/95 backdrop-blur rounded-xl shadow-card px-4 py-3 border border-gray-100">
        <p className="text-[11px] font-bold text-gray-500 mb-2">범례</p>
        <div className="space-y-1.5">
          {[
            { color: 'bg-brand-500',   label: '배송 중' },
            { color: 'bg-emerald-500', label: '집하 완료' },
            { color: 'bg-purple-500',  label: '대기 중' },
          ].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-2 text-[12px] text-gray-600">
              <span className={`w-2.5 h-2.5 rounded-full ${color}`} />
              {label}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
