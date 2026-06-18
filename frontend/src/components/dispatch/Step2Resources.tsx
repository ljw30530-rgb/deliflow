'use client'
import { useEffect, useState } from 'react'
import { Truck, User, Thermometer, Clock } from 'lucide-react'
import { api } from '@/lib/api'

interface Vehicle {
  id: string; name: string; license_plate: string
  capacity_kg: number; is_refrigerated: boolean
  available_from: string; available_until: string
}
interface Driver {
  id: string; name: string; phone: string
  work_start: string; work_end: string
}

interface Props {
  selectedVehicleIds: string[]
  selectedDriverIds: string[]
  onVehicleChange: (ids: string[]) => void
  onDriverChange: (ids: string[]) => void
  onNext: () => void
  onBack: () => void
}

function CheckItem({ checked, onClick, children }: { checked: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <div
      onClick={onClick}
      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all
        ${checked ? 'border-brand-400 bg-brand-50' : 'border-gray-100 bg-white hover:border-brand-200'}`}
    >
      <div className={`mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors
        ${checked ? 'border-brand-500 bg-brand-500' : 'border-gray-300'}`}>
        {checked && <span className="text-white text-[11px] font-bold">✓</span>}
      </div>
      {children}
    </div>
  )
}

export default function Step2Resources({ selectedVehicleIds, selectedDriverIds, onVehicleChange, onDriverChange, onNext, onBack }: Props) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.vehicles.list(), api.drivers.list()])
      .then(([v, d]) => { setVehicles(v); setDrivers(d) })
      .finally(() => setLoading(false))
  }, [])

  function toggleV(id: string) {
    onVehicleChange(selectedVehicleIds.includes(id) ? selectedVehicleIds.filter(i => i !== id) : [...selectedVehicleIds, id])
  }
  function toggleD(id: string) {
    onDriverChange(selectedDriverIds.includes(id) ? selectedDriverIds.filter(i => i !== id) : [...selectedDriverIds, id])
  }

  const canNext = selectedVehicleIds.length > 0 && selectedDriverIds.length > 0

  if (loading) return <div className="flex-1 flex items-center justify-center text-gray-400">불러오는 중...</div>

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 grid grid-cols-2 gap-6 overflow-hidden">
        {/* 차량 */}
        <div className="flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-gray-700 flex items-center gap-2">
              <Truck size={15} className="text-brand-500" /> 차량
            </h3>
            <span className="text-xs font-bold text-brand-500">{selectedVehicleIds.length}대 선택</span>
          </div>
          <div className="flex-1 overflow-y-auto space-y-2 scrollbar-hide">
            {vehicles.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-8">등록된 차량이 없습니다</p>
            ) : vehicles.map(v => (
              <CheckItem key={v.id} checked={selectedVehicleIds.includes(v.id)} onClick={() => toggleV(v.id)}>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="text-sm font-bold text-gray-800">{v.name}</span>
                    {v.is_refrigerated && (
                      <span className="flex items-center gap-0.5 text-[10px] font-semibold text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded">
                        <Thermometer size={9} />냉장
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400">{v.license_plate} · {v.capacity_kg.toLocaleString()}kg</p>
                  <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                    <Clock size={10} />{v.available_from.slice(0,5)} ~ {v.available_until.slice(0,5)}
                  </p>
                </div>
              </CheckItem>
            ))}
          </div>
        </div>

        {/* 기사 */}
        <div className="flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-gray-700 flex items-center gap-2">
              <User size={15} className="text-brand-500" /> 기사
            </h3>
            <span className="text-xs font-bold text-brand-500">{selectedDriverIds.length}명 선택</span>
          </div>
          <div className="flex-1 overflow-y-auto space-y-2 scrollbar-hide">
            {drivers.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-8">등록된 기사가 없습니다</p>
            ) : drivers.map(d => (
              <CheckItem key={d.id} checked={selectedDriverIds.includes(d.id)} onClick={() => toggleD(d.id)}>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-gray-800 mb-0.5">{d.name}</p>
                  <p className="text-xs text-gray-400">{d.phone}</p>
                  <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                    <Clock size={10} />{d.work_start.slice(0,5)} ~ {d.work_end.slice(0,5)}
                  </p>
                </div>
              </CheckItem>
            ))}
          </div>
        </div>
      </div>

      {/* 버튼 */}
      <div className="pt-4 border-t border-gray-100 mt-4 flex gap-3">
        <button onClick={onBack} className="h-12 px-6 rounded-2xl border border-gray-200 text-gray-600 font-semibold hover:bg-gray-50 transition-colors">
          이전
        </button>
        <button onClick={onNext} disabled={!canNext}
          className="flex-1 h-12 rounded-2xl bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white font-bold transition-colors">
          배차안 생성하기
        </button>
      </div>
    </div>
  )
}
