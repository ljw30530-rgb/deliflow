'use client'
import { useState, useEffect } from 'react'
import { Clock, Navigation, Users, CheckCircle, Loader2, Route } from 'lucide-react'
import { api } from '@/lib/api'

interface Plan {
  id: string; name: string; strategy: string; status: string
  total_distance_km: number | null; estimated_completion_minutes: number | null
}
interface PlanDetail extends Plan {
  routes: { driver_name: string; vehicle_name: string; waypoints: any[] }[]
  delay_risk_score: number | null
  delay_risk_label: string | null
}

const RISK_META: Record<string, { color: string; bg: string; bar: string }> = {
  '낮음': { color: 'text-emerald-600', bg: 'bg-emerald-50', bar: 'bg-emerald-400' },
  '중간': { color: 'text-orange-500',  bg: 'bg-orange-50',  bar: 'bg-orange-400' },
  '높음': { color: 'text-red-500',     bg: 'bg-red-50',     bar: 'bg-red-400'    },
}

const STRATEGY_META: Record<string, { icon: React.ReactNode; color: string; bg: string; desc: string }> = {
  delay_min:      { icon: <Clock size={20} />,      color: 'text-orange-500', bg: 'bg-orange-50',  desc: '납품 마감시간 기준 우선 배송' },
  distance_min:   { icon: <Route size={20} />,      color: 'text-brand-500',  bg: 'bg-brand-50',   desc: '총 이동거리 최소화' },
  workload_equal: { icon: <Users size={20} />,      color: 'text-purple-500', bg: 'bg-purple-50',  desc: '기사별 배송지 균등 배분' },
}

interface Props {
  date: string
  waypointIds: string[]
  vehicleIds: string[]
  driverIds: string[]
  onSelect: (plan: Plan) => void
  onBack: () => void
}

export default function Step3Plans({ date, waypointIds, vehicleIds, driverIds, onSelect, onBack }: Props) {
  const [plans, setPlans] = useState<PlanDetail[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [generated, setGenerated] = useState(false)

  async function generate() {
    setLoading(true)
    setError('')
    setGenerated(false)
    try {
      const body: any = { dispatch_date: date }
      if (waypointIds.length) body.waypoint_ids = waypointIds
      if (vehicleIds.length) body.vehicle_ids = vehicleIds
      if (driverIds.length) body.driver_ids = driverIds

      const created: Plan[] = await api.dispatch.generate(body)
      // 각 배차안 상세 조회 (경로 정보 포함)
      const details = await Promise.all(created.map(p => api.dispatch.get(p.id)))
      setPlans(details)
      setGenerated(true)
    } catch (err: any) {
      setError(err.message || '배차안 생성 실패')
    } finally {
      setLoading(false)
    }
  }

  function handleSelect(plan: PlanDetail) {
    setSelectedId(plan.id)
    onSelect(plan)
  }

  if (!generated) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-6">
        <div className="text-center">
          <div className="w-16 h-16 rounded-2xl bg-brand-50 flex items-center justify-center mx-auto mb-4">
            <Route size={32} className="text-brand-500" />
          </div>
          <h3 className="text-lg font-bold text-gray-800 mb-1">배차안 자동 생성</h3>
          <p className="text-sm text-gray-400">AI가 3가지 배차 전략을 동시에 계산합니다</p>
          <div className="flex gap-4 justify-center mt-4 text-sm text-gray-500">
            <span>배송지 <b className="text-gray-700">{waypointIds.length}건</b></span>
            <span>차량 <b className="text-gray-700">{vehicleIds.length}대</b></span>
            <span>기사 <b className="text-gray-700">{driverIds.length}명</b></span>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 text-sm text-red-600 max-w-sm text-center">
            {error}
          </div>
        )}

        <div className="flex gap-3">
          <button onClick={onBack} className="h-12 px-6 rounded-2xl border border-gray-200 text-gray-600 font-semibold hover:bg-gray-50 transition-colors">
            이전
          </button>
          <button
            onClick={generate}
            disabled={loading}
            className="h-12 px-10 rounded-2xl bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white font-bold transition-colors flex items-center gap-2"
          >
            {loading && <Loader2 size={16} className="animate-spin" />}
            {loading ? '생성 중...' : '배차안 생성하기'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <p className="text-sm text-gray-500 mb-5">
        3가지 배차안이 생성됐습니다. 가장 적합한 안을 선택하세요.
      </p>

      <div className="flex-1 grid grid-cols-3 gap-4 overflow-y-auto pb-2">
        {plans.map(plan => {
          const meta = STRATEGY_META[plan.strategy] ?? STRATEGY_META.distance_min
          const isSelected = plan.id === selectedId
          const totalStops = plan.routes.reduce((s, r) => s + r.waypoints.length, 0)

          return (
            <div key={plan.id} className={`
              flex flex-col rounded-2xl border-2 p-5 transition-all cursor-pointer
              ${isSelected ? 'border-brand-500 shadow-popup bg-white' : 'border-gray-100 bg-white hover:border-brand-300 hover:shadow-card'}
            `} onClick={() => handleSelect(plan)}>

              {/* 전략 헤더 */}
              <div className={`w-11 h-11 rounded-xl ${meta.bg} flex items-center justify-center mb-3`}>
                <span className={meta.color}>{meta.icon}</span>
              </div>
              <h4 className="text-base font-black text-gray-800 mb-0.5">{plan.name}</h4>
              <p className="text-xs text-gray-400 mb-4">{meta.desc}</p>

              {/* 핵심 지표 */}
              <div className="grid grid-cols-2 gap-2 mb-4">
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-[10px] text-gray-400 font-medium mb-0.5">총 이동거리</p>
                  <p className="text-lg font-black text-gray-700">
                    {plan.total_distance_km?.toFixed(1) ?? '—'}<span className="text-xs font-normal text-gray-400 ml-0.5">km</span>
                  </p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-[10px] text-gray-400 font-medium mb-0.5">예상 완료</p>
                  <p className="text-lg font-black text-gray-700">
                    {plan.estimated_completion_minutes ?? '—'}<span className="text-xs font-normal text-gray-400 ml-0.5">분</span>
                  </p>
                </div>
              </div>
              <div className="bg-gray-50 rounded-xl px-3 py-2 mb-4 text-center">
                <span className="text-xs text-gray-400">총 배송지 </span>
                <span className="text-sm font-bold text-gray-700">{totalStops}건</span>
              </div>

              {/* 지연 위험도 */}
              {plan.delay_risk_label && (() => {
                const risk = RISK_META[plan.delay_risk_label] ?? RISK_META['중간']
                const pct = Math.round((plan.delay_risk_score ?? 0) * 100)
                return (
                  <div className={`rounded-xl px-3 py-2.5 mb-4 ${risk.bg}`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-bold text-gray-500">지연 위험도</span>
                      <span className={`text-[11px] font-black ${risk.color}`}>{plan.delay_risk_label} {pct}%</span>
                    </div>
                    <div className="h-1.5 bg-white/60 rounded-full overflow-hidden">
                      <div className={`h-full ${risk.bar} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })()}

              {/* 경로 요약 */}
              <div className="space-y-1.5 mb-5 flex-1">
                {plan.routes.map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-xs bg-white border border-gray-100 rounded-lg px-3 py-2">
                    <span className="font-semibold text-gray-700 truncate">{r.driver_name}</span>
                    <span className="text-gray-400 shrink-0 ml-2">{r.waypoints.length}건</span>
                  </div>
                ))}
              </div>

              {/* 선택 버튼 */}
              <button
                onClick={e => { e.stopPropagation(); handleSelect(plan) }}
                className={`w-full h-11 rounded-xl font-bold text-sm transition-colors flex items-center justify-center gap-2
                  ${isSelected
                    ? 'bg-brand-500 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-brand-50 hover:text-brand-600'}`}
              >
                {isSelected && <CheckCircle size={15} />}
                {isSelected ? '선택됨' : '이 배차안 선택'}
              </button>
            </div>
          )
        })}
      </div>

      <div className="pt-4 border-t border-gray-100 mt-2 flex gap-3">
        <button onClick={() => { setGenerated(false); setPlans([]); setSelectedId(null) }}
          className="h-12 px-6 rounded-2xl border border-gray-200 text-gray-600 font-semibold hover:bg-gray-50 transition-colors">
          다시 생성
        </button>
        <button
          onClick={() => { if (selectedId) { const p = plans.find(p => p.id === selectedId); if (p) onSelect(p) } }}
          disabled={!selectedId}
          className="flex-1 h-12 rounded-2xl bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white font-bold transition-colors"
        >
          선택한 배차안으로 진행
        </button>
      </div>
    </div>
  )
}
