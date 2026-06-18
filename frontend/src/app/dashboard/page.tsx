'use client'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Sidebar from '@/components/Sidebar'
import MapView from '@/components/MapView'
import { api } from '@/lib/api'
import type { DeliveryItem, DashboardStats } from '@/types'

// 백엔드 데이터 → DeliveryItem 변환
function transformPlanToDeliveries(plan: any): DeliveryItem[] {
  if (!plan?.routes) return []
  const items: DeliveryItem[] = []
  for (const route of plan.routes) {
    for (const wp of route.waypoints ?? []) {
      const status =
        wp.status === 'completed' ? 'completed' :
        wp.status === 'failed'    ? 'completed' : 'delivering'
      items.push({
        id:          wp.route_waypoint_id,
        orderNumber: `DFL-${wp.route_waypoint_id.slice(-4).toUpperCase()}`,
        recipient:   wp.waypoint_name,
        address:     wp.address,
        time:        wp.estimated_arrival
          ? new Date(wp.estimated_arrival).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
          : '--:--',
        distanceKm:  route.estimated_distance_km
          ? route.estimated_distance_km / (route.waypoints?.length || 1)
          : 0,
        status,
        timeWindow: wp.estimated_arrival
          ? new Date(wp.estimated_arrival).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
          : undefined,
        driverName: route.driver_name,
      })
    }
  }
  return items
}

// 데모용 mock 데이터 (API 연결 전 또는 데이터 없을 때 사용)
const MOCK: DeliveryItem[] = [
  { id: '1', orderNumber: 'DFL-8524', recipient: '김민수', address: '서울시 강남구 테헤란로 123', time: '14:23', distanceKm: 2.3, status: 'delivering', lat: 37.5172, lng: 127.0473, timeWindow: '15:30' },
  { id: '2', orderNumber: 'DFL-8525', recipient: '이영희', address: '서울시 서초구 반포대로 58',  time: '14:15', distanceKm: 4.1, status: 'delivering', lat: 37.4979, lng: 127.0276 },
  { id: '3', orderNumber: 'DFL-8526', recipient: '박철수', address: '서울시 송파구 올림픽로 300', time: '13:45', distanceKm: 6.8, status: 'delivering', lat: 37.5140, lng: 127.1000 },
  { id: '4', orderNumber: 'DFL-8523', recipient: '최지영', address: '서울시 마포구 홍익로 10',   time: '13:10', distanceKm: 1.2, status: 'completed',  lat: 37.5563, lng: 126.9236 },
  { id: '5', orderNumber: 'DFL-8522', recipient: '정대현', address: '서울시 용산구 이태원로 45', time: '12:55', distanceKm: 3.4, status: 'completed',  lat: 37.5340, lng: 126.9946 },
  { id: '6', orderNumber: 'DFL-8521', recipient: '한소희', address: '서울시 성동구 왕십리로 22', time: '12:30', distanceKm: 0.0, status: 'waiting',   lat: 37.5326, lng: 127.0246 },
]

function calcStats(deliveries: DeliveryItem[]): DashboardStats {
  return {
    delivering: deliveries.filter(d => d.status === 'delivering').length,
    completed:  deliveries.filter(d => d.status === 'completed').length,
    waiting:    deliveries.filter(d => d.status === 'waiting').length,
    total:      deliveries.length,
  }
}

export default function DashboardPage() {
  const router = useRouter()
  const [deliveries, setDeliveries] = useState<DeliveryItem[]>(MOCK)
  const [activeId, setActiveId] = useState<string>(MOCK[0].id)
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    const token = localStorage.getItem('token')
    if (!token) { router.push('/login'); return }

    try {
      const today = new Date().toISOString().split('T')[0]
      const plans = await api.dispatch.list(today)
      const selected = plans.find((p: any) => p.status === 'selected' || p.status === 'sent')
      if (selected) {
        const detail = await api.dispatch.get(selected.id)
        const items = transformPlanToDeliveries(detail)
        if (items.length > 0) {
          setDeliveries(items)
          setActiveId(items[0].id)
        }
      }
    } catch {
      // API 연결 실패 시 mock 데이터 유지
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => { loadData() }, [loadData])

  // 30초마다 자동 새로고침
  useEffect(() => {
    const id = setInterval(loadData, 30_000)
    return () => clearInterval(id)
  }, [loadData])

  function handleLogout() {
    localStorage.removeItem('token')
    router.push('/login')
  }

  const stats = calcStats(deliveries)

  return (
    <div className="flex h-screen overflow-hidden bg-surface">
      <Sidebar
        stats={stats}
        deliveries={deliveries}
        activeId={activeId}
        onCardClick={setActiveId}
        onAddClick={() => router.push('/dispatch')}
        onLogout={handleLogout}
      />
      <MapView
        deliveries={deliveries}
        activeId={activeId}
        onMarkerClick={setActiveId}
      />
    </div>
  )
}
