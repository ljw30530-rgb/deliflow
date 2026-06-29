'use client'
import Script from 'next/script'
import { useEffect, useRef, useState, useMemo } from 'react'
import { Package, MapPin } from 'lucide-react'
import type { DeliveryItem } from '@/types'

const ROUTE_COLORS = ['#4F46E5', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899']

declare global {
  interface Window { kakao: any }
}

interface Props {
  deliveries: DeliveryItem[]
  activeId?: string
  loading?: boolean
  onMarkerClick?: (id: string) => void
}

export default function MapView({ deliveries, activeId, loading, onMarkerClick }: Props) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const overlaysRef = useRef<any[]>([])
  const polylinesRef = useRef<any[]>([])
  const [mapReady, setMapReady] = useState(false)

  const active = deliveries.find(d => d.id === activeId)
  const isEmpty = !loading && deliveries.length === 0

  // 기사별 그룹 + 색상 (순서 보장)
  const driverGroups = useMemo(() => {
    const groups = new Map<string, { items: DeliveryItem[]; color: string }>()
    let colorIdx = 0
    deliveries.forEach(d => {
      const key = d.driverName ?? '기사'
      if (!groups.has(key)) {
        groups.set(key, { items: [], color: ROUTE_COLORS[colorIdx++ % ROUTE_COLORS.length] })
      }
      groups.get(key)!.items.push(d)
    })
    return groups
  }, [deliveries])

  function initMap() {
    if (!mapRef.current || mapInstanceRef.current) return
    if (!window.kakao?.maps) return
    window.kakao.maps.load(() => {
      if (mapInstanceRef.current) return
      mapInstanceRef.current = new window.kakao.maps.Map(mapRef.current, {
        center: new window.kakao.maps.LatLng(37.5326, 127.024),
        level: 8,
      })
      setMapReady(true)
    })
  }

  // 이미 SDK가 로드된 경우 (HMR 등)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.kakao?.maps) initMap()
  }, [])

  // 마커·경로선 업데이트
  useEffect(() => {
    if (!mapReady || !mapInstanceRef.current) return

    overlaysRef.current.forEach(o => o.setMap(null))
    polylinesRef.current.forEach(p => p.setMap(null))
    overlaysRef.current = []
    polylinesRef.current = []

    if (deliveries.length === 0) return

    const bounds = new window.kakao.maps.LatLngBounds()
    let hasCoords = false

    driverGroups.forEach(({ items, color }) => {
      const routePoints: any[] = []

      items.forEach((item, seqIdx) => {
        if (item.lat == null || item.lng == null) return
        const pos = new window.kakao.maps.LatLng(item.lat, item.lng)
        bounds.extend(pos)
        hasCoords = true
        routePoints.push(pos)

        const isActive = item.id === activeId
        const size = isActive ? 44 : 32
        const fontSize = isActive ? 15 : 12
        const el = document.createElement('div')
        el.innerHTML = `
          <div style="
            width:${size}px;height:${size}px;
            background:${color};border-radius:50%;
            border:3px solid white;
            box-shadow:0 2px 10px rgba(0,0,0,.3);
            display:flex;align-items:center;justify-content:center;
            color:white;font-size:${fontSize}px;font-weight:700;
            cursor:pointer;transition:all .15s;
          ">${seqIdx + 1}</div>
        `
        el.firstElementChild!.addEventListener('click', () => onMarkerClick?.(item.id))

        const overlay = new window.kakao.maps.CustomOverlay({
          position: pos,
          content: el,
          yAnchor: 0.5,
        })
        overlay.setMap(mapInstanceRef.current)
        overlaysRef.current.push(overlay)
      })

      if (routePoints.length >= 2) {
        const line = new window.kakao.maps.Polyline({
          path: routePoints,
          strokeWeight: 3,
          strokeColor: color,
          strokeOpacity: 0.75,
          strokeStyle: 'solid',
        })
        line.setMap(mapInstanceRef.current)
        polylinesRef.current.push(line)
      }
    })

    if (hasCoords) mapInstanceRef.current.setBounds(bounds, 80)
  }, [driverGroups, activeId, mapReady, onMarkerClick, deliveries.length])

  return (
    <div className="relative flex-1 overflow-hidden">
      <Script
        src={`//dapi.kakao.com/v2/maps/sdk.js?appkey=${process.env.NEXT_PUBLIC_KAKAO_MAP_KEY}&autoload=false`}
        strategy="afterInteractive"
        onLoad={initMap}
      />

      {/* 실제 카카오 지도 */}
      <div ref={mapRef} className="w-full h-full" />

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

      {/* 활성 배송 팝업 */}
      {active && (
        <div className="absolute top-6 left-6 bg-white rounded-2xl shadow-popup p-4 w-52 border border-brand-100 z-10">
          <div className="flex items-start gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-brand-500 flex items-center justify-center shrink-0">
              <Package size={18} className="text-white" />
            </div>
            <div>
              <p className="text-[11px] text-gray-400 font-medium">선택된 배송</p>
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

      {/* 기사별 색상 범례 */}
      {driverGroups.size > 0 && (
        <div className="absolute bottom-6 left-6 bg-white/95 backdrop-blur rounded-xl shadow-card px-4 py-3 border border-gray-100 z-10">
          <p className="text-[11px] font-bold text-gray-500 mb-2">기사별 경로</p>
          <div className="space-y-1.5">
            {Array.from(driverGroups.entries()).map(([name, { color }]) => (
              <div key={name} className="flex items-center gap-2 text-[12px] text-gray-600">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />
                {name}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
