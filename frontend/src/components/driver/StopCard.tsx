'use client'
import { useRef, useState } from 'react'
import { ChevronDown, ChevronUp, MapPin, Clock, Thermometer, ClipboardCheck, RotateCcw, Camera, CheckCircle2, Loader2 } from 'lucide-react'
import NavButtons from './NavButtons'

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
  constraint: {
    requires_refrigeration: boolean
    requires_inspection: boolean
    requires_return_pickup: boolean
    unloading_location: string | null
    special_notes: string | null
  } | null
  nav_links: { tmap?: string | null; kakao?: string | null; naver?: string | null }
}

interface Props {
  stop: Stop
  token: string
  isExpanded: boolean
  onToggle: () => void
  onUpdate: (updated: Partial<Stop>) => void
}

export default function StopCard({ stop, token, isExpanded, onToggle, onUpdate }: Props) {
  const [completing, setCompleting] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [memo, setMemo] = useState(stop.driver_memo ?? '')
  const [photoPreview, setPhotoPreview] = useState<string | null>(stop.completion_photo_url ?? null)
  const fileRef = useRef<HTMLInputElement>(null)

  const isDone = stop.status === 'completed'

  async function handleComplete() {
    setCompleting(true)
    try {
      const url = `/api/v1/driver/${token}/stops/${stop.route_waypoint_id}/complete`
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driver_memo: memo || null }),
      })
      const json = await res.json()
      onUpdate({ status: json.data.status, actual_arrival: json.data.actual_arrival, driver_memo: json.data.driver_memo })
    } finally {
      setCompleting(false)
    }
  }

  async function handleUncomplete() {
    setCompleting(true)
    try {
      const res = await fetch(`/api/v1/driver/${token}/stops/${stop.route_waypoint_id}/complete`, { method: 'DELETE' })
      const json = await res.json()
      onUpdate({ status: json.data.status, actual_arrival: null })
    } finally {
      setCompleting(false)
    }
  }

  async function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoPreview(URL.createObjectURL(file))
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch(`/api/v1/driver/${token}/stops/${stop.route_waypoint_id}/photo`, {
        method: 'POST', body: form,
      })
      const json = await res.json()
      onUpdate({ completion_photo_url: json.data.photo_url })
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const arrivalTime = stop.actual_arrival
    ? new Date(stop.actual_arrival).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
    : null

  return (
    <div className={`rounded-2xl border overflow-hidden transition-all ${isDone ? 'border-emerald-200 bg-emerald-50/40' : 'border-gray-200 bg-white'}`}>
      {/* 헤더 (항상 표시) */}
      <button onClick={onToggle} className="w-full flex items-center gap-3 p-4 text-left active:bg-gray-50">
        {/* 순서 인디케이터 */}
        <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-black text-sm
          ${isDone ? 'bg-emerald-500 text-white' : 'bg-brand-500 text-white'}`}>
          {isDone ? '✓' : stop.sequence}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className={`text-[15px] font-bold truncate ${isDone ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
              {stop.name}
            </span>
            {stop.constraint?.requires_refrigeration && (
              <span className="shrink-0 flex items-center gap-0.5 text-[10px] font-semibold text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded-md">
                <Thermometer size={9} />냉장
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span className="truncate">{stop.address}</span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          {stop.time_window_end && (
            <span className={`text-xs font-bold ${isDone ? 'text-gray-400' : 'text-orange-500'}`}>
              ~{stop.time_window_end.slice(0, 5)}
            </span>
          )}
          {isDone && arrivalTime && (
            <span className="text-[10px] text-emerald-600 font-medium">{arrivalTime} 완료</span>
          )}
          {isExpanded ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
        </div>
      </button>

      {/* 확장 상세 */}
      {isExpanded && (
        <div className="px-4 pb-4 border-t border-gray-100 pt-4 space-y-4">
          {/* 상세 정보 */}
          <div className="space-y-2">
            <div className="flex items-start gap-2 text-sm">
              <MapPin size={14} className="text-gray-400 mt-0.5 shrink-0" />
              <span className="text-gray-600">{stop.address}</span>
            </div>
            {(stop.time_window_start || stop.time_window_end) && (
              <div className="flex items-center gap-2 text-sm">
                <Clock size={14} className="text-gray-400 shrink-0" />
                <span className="text-gray-600">
                  납품시간 {stop.time_window_start?.slice(0,5) ?? '--'} ~ {stop.time_window_end?.slice(0,5) ?? '--'}
                </span>
              </div>
            )}
            {stop.constraint?.unloading_location && (
              <div className="bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 text-sm text-amber-700 font-medium">
                🏗 하역위치: {stop.constraint.unloading_location}
              </div>
            )}
            {stop.constraint?.special_notes && (
              <div className="bg-gray-50 rounded-xl px-3 py-2 text-sm text-gray-600">
                📋 {stop.constraint.special_notes}
              </div>
            )}
            {stop.notes && (
              <div className="bg-gray-50 rounded-xl px-3 py-2 text-sm text-gray-600">
                {stop.notes}
              </div>
            )}
            {/* 제약 뱃지 */}
            <div className="flex flex-wrap gap-1.5">
              {stop.constraint?.requires_inspection && (
                <span className="flex items-center gap-1 text-xs font-semibold text-purple-600 bg-purple-50 px-2 py-1 rounded-lg">
                  <ClipboardCheck size={11} />검수 필요
                </span>
              )}
              {stop.constraint?.requires_return_pickup && (
                <span className="flex items-center gap-1 text-xs font-semibold text-orange-600 bg-orange-50 px-2 py-1 rounded-lg">
                  <RotateCcw size={11} />반품 회수
                </span>
              )}
            </div>
          </div>

          {/* 길안내 버튼 */}
          <div>
            <p className="text-xs font-bold text-gray-400 mb-2">길안내</p>
            <NavButtons links={stop.nav_links} />
          </div>

          {/* 메모 */}
          {!isDone && (
            <div>
              <p className="text-xs font-bold text-gray-400 mb-1.5">메모 (선택)</p>
              <textarea
                value={memo}
                onChange={e => setMemo(e.target.value)}
                placeholder="특이사항 입력..."
                rows={2}
                className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-400 resize-none"
              />
            </div>
          )}

          {/* 사진 */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-xs font-bold text-gray-400">완료 사진</p>
              {uploading && <Loader2 size={13} className="animate-spin text-brand-400" />}
            </div>
            {photoPreview ? (
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoPreview.startsWith('blob:') ? photoPreview : `/uploads/${photoPreview.split('/').pop()}`}
                  alt="완료 사진" className="w-full h-36 object-cover rounded-xl" loading="lazy" />
                <button onClick={() => fileRef.current?.click()}
                  className="absolute bottom-2 right-2 bg-black/50 text-white text-xs px-2 py-1 rounded-lg">
                  재촬영
                </button>
              </div>
            ) : (
              <button onClick={() => fileRef.current?.click()}
                className="w-full h-24 border-2 border-dashed border-gray-200 rounded-xl flex flex-col items-center justify-center gap-1.5 text-gray-400 hover:border-brand-300 transition-colors">
                <Camera size={20} />
                <span className="text-xs">사진 촬영 또는 선택</span>
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={handlePhoto} className="hidden" />
          </div>

          {/* 완료/취소 버튼 */}
          {isDone ? (
            <button onClick={handleUncomplete} disabled={completing}
              className="w-full h-13 py-3.5 rounded-2xl border-2 border-gray-200 text-gray-500 font-bold text-sm flex items-center justify-center gap-2 active:bg-gray-50 disabled:opacity-50">
              {completing ? <Loader2 size={16} className="animate-spin" /> : <RotateCcw size={16} />}
              완료 취소
            </button>
          ) : (
            <button onClick={handleComplete} disabled={completing}
              className="w-full py-4 rounded-2xl bg-emerald-500 active:bg-emerald-600 text-white font-black text-base flex items-center justify-center gap-2 disabled:opacity-50 shadow-sm">
              {completing ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
              배송 완료
            </button>
          )}
        </div>
      )}
    </div>
  )
}
