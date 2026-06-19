'use client'
import { useEffect, useState, useRef } from 'react'
import { MapPin, Clock, Thermometer, Search, Upload, CheckSquare, Square } from 'lucide-react'
import { api } from '@/lib/api'

interface Waypoint {
  id: string
  name: string
  address: string
  time_window_start: string | null
  time_window_end: string | null
  service_time_minutes: number
  constraint: { requires_refrigeration: boolean } | null
}

interface Props {
  date: string
  selectedIds: string[]
  onDateChange: (d: string) => void
  onSelectionChange: (ids: string[]) => void
  onNext: () => void
}

export default function Step1Waypoints({ date, selectedIds, onDateChange, onSelectionChange, onNext }: Props) {
  const [waypoints, setWaypoints] = useState<Waypoint[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api.waypoints.list()
      .then(setWaypoints)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const filtered = waypoints.filter(w =>
    w.name.includes(search) || w.address.includes(search)
  )

  function toggle(id: string) {
    onSelectionChange(
      selectedIds.includes(id) ? selectedIds.filter(i => i !== id) : [...selectedIds, id]
    )
  }

  function toggleAll() {
    onSelectionChange(
      selectedIds.length === filtered.length ? [] : filtered.map(w => w.id)
    )
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setUploadMsg('')
    try {
      const result = await api.waypoints.upload(file)
      setUploadMsg(`✓ ${result.created}건 등록완료${result.error_count ? ` (오류 ${result.error_count}건)` : ''}`)
      const fresh = await api.waypoints.list()
      setWaypoints(fresh)
      onSelectionChange(fresh.map((w: Waypoint) => w.id))
    } catch (err: any) {
      setUploadMsg(`오류: ${err.message}`)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const allSelected = filtered.length > 0 && filtered.every(w => selectedIds.includes(w.id))

  return (
    <div className="flex flex-col h-full">
      {/* 날짜 + 업로드 */}
      <div className="flex items-center gap-3 mb-5">
        <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-4 h-11">
          <span className="text-xs font-semibold text-gray-400">배송일</span>
          <input
            type="date"
            value={date}
            onChange={e => onDateChange(e.target.value)}
            className="text-sm font-semibold text-gray-700 outline-none bg-transparent"
          />
        </div>
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-2 h-11 px-4 rounded-xl border border-dashed border-brand-400 text-brand-500 text-sm font-semibold hover:bg-brand-50 transition-colors disabled:opacity-50"
        >
          <Upload size={15} />
          {uploading ? '업로드 중...' : '엑셀 업로드'}
        </button>
        <input ref={fileRef} type="file" accept=".xlsx,.csv" onChange={handleUpload} className="hidden" />
        {uploadMsg && (
          <span className={`text-xs font-medium px-3 py-1.5 rounded-lg ${uploadMsg.startsWith('✓') ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'}`}>
            {uploadMsg}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <a
            href="/api/v1/waypoints/upload/template"
            download
            className="text-xs text-gray-400 underline hover:text-brand-500"
          >
            템플릿 다운로드
          </a>
        </div>
      </div>

      {/* 검색 + 전체선택 */}
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1 relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="거래처명, 주소 검색"
            className="w-full h-10 pl-9 pr-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-50"
          />
        </div>
        <button onClick={toggleAll} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-brand-500 font-medium">
          {allSelected ? <CheckSquare size={16} className="text-brand-500" /> : <Square size={16} />}
          전체 선택
        </button>
        <span className="text-sm font-bold text-brand-500">{selectedIds.length}건 선택</span>
      </div>

      {/* 배송지 목록 */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1 scrollbar-hide">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-gray-400 text-sm">불러오는 중...</div>
        ) : waypoints.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-gray-400 gap-2">
            <MapPin size={28} className="opacity-30" />
            <p className="text-sm">등록된 배송지가 없습니다.</p>
            <div className="flex gap-3 mt-1">
              <button onClick={() => fileRef.current?.click()}
                className="text-xs text-brand-500 underline hover:text-brand-600">
                엑셀 업로드
              </button>
              <a href="/waypoints" className="text-xs text-brand-500 underline hover:text-brand-600">
                직접 등록하기
              </a>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-gray-400 gap-2">
            <Search size={28} className="opacity-30" />
            <p className="text-sm">"{search}"에 대한 검색 결과가 없습니다.</p>
          </div>
        ) : filtered.map(w => {
          const checked = selectedIds.includes(w.id)
          return (
            <div
              key={w.id}
              onClick={() => toggle(w.id)}
              className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition-all
                ${checked ? 'border-brand-400 bg-brand-50' : 'border-gray-100 bg-white hover:border-brand-200'}`}
            >
              <div className={`mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors
                ${checked ? 'border-brand-500 bg-brand-500' : 'border-gray-300'}`}>
                {checked && <span className="text-white text-xs font-bold">✓</span>}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-bold text-gray-800">{w.name}</span>
                  {w.constraint?.requires_refrigeration && (
                    <span className="flex items-center gap-0.5 text-[10px] font-semibold text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded-md">
                      <Thermometer size={9} />냉장
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 text-xs text-gray-400 mb-1">
                  <MapPin size={11} />
                  <span className="truncate">{w.address}</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-400">
                  {(w.time_window_start || w.time_window_end) && (
                    <span className="flex items-center gap-1">
                      <Clock size={11} />
                      {w.time_window_start?.slice(0, 5) ?? '--'} ~ {w.time_window_end?.slice(0, 5) ?? '--'}
                    </span>
                  )}
                  <span>하역 {w.service_time_minutes}분</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* 다음 버튼 */}
      <div className="pt-4 border-t border-gray-100 mt-4">
        <button
          onClick={onNext}
          disabled={selectedIds.length === 0 || !date}
          className="w-full h-12 rounded-2xl bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white font-bold transition-colors"
        >
          다음 — 차량·기사 선택
        </button>
      </div>
    </div>
  )
}
