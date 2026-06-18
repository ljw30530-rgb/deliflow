'use client'
import { useEffect, useState } from 'react'
import { Truck, AlertCircle, CheckCircle2 } from 'lucide-react'
import StopCard from '@/components/driver/StopCard'

interface Stop {
  route_waypoint_id: string
  sequence: number
  name: string
  address: string
  time_window_start: string | null
  time_window_end: string | null
  service_time_minutes: number
  notes: string | null
  status: 'pending' | 'completed' | 'failed'
  actual_arrival: string | null
  completion_photo_url: string | null
  driver_memo: string | null
  constraint: any
  nav_links: any
}

interface Route {
  driver_name: string
  dispatch_date: string
  total_stops: number
  completed_stops: number
  stops: Stop[]
}

export default function DriverPage({ params }: { params: { token: string } }) {
  const { token } = params
  const [route, setRoute] = useState<Route | null>(null)
  const [error, setError] = useState<{ status: number; message: string } | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/v1/driver/${token}`)
      .then(async res => {
        if (!res.ok) {
          const status = res.status
          const json = await res.json().catch(() => ({}))
          throw { status, message: json.detail ?? '알 수 없는 오류' }
        }
        return res.json()
      })
      .then(json => {
        setRoute(json.data)
        // 첫 번째 미완료 배송지 자동 열기
        const firstPending = json.data.stops.find((s: Stop) => s.status === 'pending')
        if (firstPending) setExpandedId(firstPending.route_waypoint_id)
      })
      .catch((err: any) => setError(err))
  }, [token])

  function updateStop(id: string, updates: Partial<Stop>) {
    setRoute(prev => {
      if (!prev) return prev
      const stops = prev.stops.map(s => s.route_waypoint_id === id ? { ...s, ...updates } : s)
      const completed_stops = stops.filter(s => s.status === 'completed').length
      return { ...prev, stops, completed_stops }
    })
  }

  // ── 로딩 ────────────────────────────────────────────────────────────────
  if (!route && !error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="flex flex-col items-center gap-3 text-gray-400">
          <div className="w-10 h-10 border-4 border-brand-200 border-t-brand-500 rounded-full animate-spin" />
          <p className="text-sm">배송 정보를 불러오는 중...</p>
        </div>
      </div>
    )
  }

  // ── 오류 ────────────────────────────────────────────────────────────────
  if (error) {
    const isExpired = error.status === 410
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface px-6">
        <div className="text-center max-w-sm">
          <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center mx-auto mb-4">
            <AlertCircle size={32} className="text-red-400" />
          </div>
          <h2 className="text-lg font-black text-gray-800 mb-2">
            {isExpired ? '링크가 만료됐습니다' : '잘못된 링크입니다'}
          </h2>
          <p className="text-sm text-gray-500">
            {isExpired
              ? '배송 링크는 당일 자정에 만료됩니다.\n배차 담당자에게 문의해주세요.'
              : '링크가 올바르지 않습니다.\n배차 담당자에게 문의해주세요.'}
          </p>
        </div>
      </div>
    )
  }

  const allDone = route!.completed_stops === route!.total_stops
  const progress = route!.total_stops > 0
    ? Math.round((route!.completed_stops / route!.total_stops) * 100)
    : 0

  return (
    <div className="min-h-screen bg-surface">
      {/* 헤더 */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-lg mx-auto px-4 py-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-brand-500 flex items-center justify-center shrink-0">
              <Truck size={17} className="text-white" />
            </div>
            <div className="flex-1">
              <p className="text-[13px] text-gray-400">{route!.dispatch_date} 배송</p>
              <p className="text-[16px] font-black text-gray-800">{route!.driver_name} 기사님</p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-black text-brand-500">{route!.completed_stops}<span className="text-sm font-normal text-gray-400">/{route!.total_stops}</span></p>
              <p className="text-[11px] text-gray-400">완료</p>
            </div>
          </div>

          {/* 진행 바 */}
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-400 to-emerald-400 rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      {/* 전체 완료 배너 */}
      {allDone && (
        <div className="max-w-lg mx-auto px-4 pt-4">
          <div className="bg-emerald-500 rounded-2xl p-5 flex items-center gap-4 text-white shadow-sm">
            <CheckCircle2 size={36} />
            <div>
              <p className="font-black text-lg">오늘 배송 완료!</p>
              <p className="text-emerald-100 text-sm">수고하셨습니다 🎉</p>
            </div>
          </div>
        </div>
      )}

      {/* 배송지 목록 */}
      <div className="max-w-lg mx-auto px-4 py-4 space-y-3 pb-10">
        {route!.stops.map(stop => (
          <StopCard
            key={stop.route_waypoint_id}
            stop={stop}
            token={token}
            isExpanded={expandedId === stop.route_waypoint_id}
            onToggle={() => setExpandedId(prev =>
              prev === stop.route_waypoint_id ? null : stop.route_waypoint_id
            )}
            onUpdate={updates => updateStop(stop.route_waypoint_id, updates)}
          />
        ))}
      </div>

      {/* 하단 여백 (모바일 safe area) */}
      <div className="h-6" />
    </div>
  )
}
