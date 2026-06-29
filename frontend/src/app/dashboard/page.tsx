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
        id:          wp.waypoint_id,
        orderNumber: `DFL-${wp.waypoint_id.toString().slice(-4).toUpperCase()}`,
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
        lat: wp.lat != null ? Number(wp.lat) : undefined,
        lng: wp.lng != null ? Number(wp.lng) : undefined,
      })
    }
  }
  return items
}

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
  const [deliveries, setDeliveries] = useState<DeliveryItem[]>([])
  const [activeId, setActiveId] = useState<string>('')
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
        setDeliveries(items)
        if (items.length > 0) setActiveId(items[0].id)
      } else {
        setDeliveries([])
      }
    } catch {
      setDeliveries([])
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
        loading={loading}
        onCardClick={setActiveId}
        onAddClick={() => router.push('/dispatch')}
        onLogout={handleLogout}
      />
      <MapView
        deliveries={deliveries}
        activeId={activeId}
        loading={loading}
        onMarkerClick={setActiveId}
      />
    </div>
  )
}
