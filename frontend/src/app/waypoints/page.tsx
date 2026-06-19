'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, MapPin, Clock, Thermometer, Upload, Search, Pencil, ToggleRight, ToggleLeft, ClipboardCheck, RotateCcw, Crosshair, MoreHorizontal, Trash2 } from 'lucide-react'
import AdminHeader from '@/components/AdminHeader'
import Modal from '@/components/Modal'
import { api } from '@/lib/api'

interface Waypoint {
  id: string; name: string; address: string
  lat: number | null; lng: number | null
  time_window_start: string | null; time_window_end: string | null
  service_time_minutes: number; notes: string | null; is_active: boolean
  constraint: {
    requires_refrigeration: boolean; requires_inspection: boolean
    requires_return_pickup: boolean; unloading_location: string | null; special_notes: string | null
  } | null
}

const EMPTY_FORM = {
  name: '', address: '', lat: '', lng: '',
  time_window_start: '', time_window_end: '',
  service_time_minutes: 15, notes: '',
  requires_refrigeration: false, requires_inspection: false,
  requires_return_pickup: false, unloading_location: '', special_notes: '',
}

export default function WaypointsPage() {
  const router = useRouter()
  const [waypoints, setWaypoints] = useState<Waypoint[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState<'add' | Waypoint | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState('')
  const [geocoding, setGeocoding] = useState(false)
  const [geocodeMsg, setGeocodeMsg] = useState('')
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!localStorage.getItem('token')) { router.push('/login'); return }
    load()
  }, [router])

  async function load() {
    try { setWaypoints(await api.waypoints.list()) } finally { setLoading(false) }
  }

  function openAdd() { setForm(EMPTY_FORM); setError(''); setModal('add') }
  function openEdit(w: Waypoint) {
    setForm({
      name: w.name, address: w.address,
      lat: w.lat?.toString() ?? '', lng: w.lng?.toString() ?? '',
      time_window_start: w.time_window_start?.slice(0,5) ?? '',
      time_window_end: w.time_window_end?.slice(0,5) ?? '',
      service_time_minutes: w.service_time_minutes,
      notes: w.notes ?? '',
      requires_refrigeration: w.constraint?.requires_refrigeration ?? false,
      requires_inspection: w.constraint?.requires_inspection ?? false,
      requires_return_pickup: w.constraint?.requires_return_pickup ?? false,
      unloading_location: w.constraint?.unloading_location ?? '',
      special_notes: w.constraint?.special_notes ?? '',
    })
    setError(''); setModal(w)
  }

  function field(key: keyof typeof EMPTY_FORM) {
    return { value: form[key] as any, onChange: (e: any) => setForm(f => ({ ...f, [key]: e.target.value })) }
  }

  async function save() {
    setSaving(true); setError('')
    try {
      const body = {
        name: form.name, address: form.address,
        lat: form.lat ? Number(form.lat) : null,
        lng: form.lng ? Number(form.lng) : null,
        time_window_start: form.time_window_start ? form.time_window_start + ':00' : null,
        time_window_end: form.time_window_end ? form.time_window_end + ':00' : null,
        service_time_minutes: Number(form.service_time_minutes),
        notes: form.notes || null,
        constraint: {
          requires_refrigeration: form.requires_refrigeration,
          requires_inspection: form.requires_inspection,
          requires_return_pickup: form.requires_return_pickup,
          unloading_location: form.unloading_location || null,
          special_notes: form.special_notes || null,
        },
      }
      if (modal === 'add') {
        await api.waypoints.create(body)
      } else {
        await fetch(`/api/v1/waypoints/${(modal as Waypoint).id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
          body: JSON.stringify(body),
        })
      }
      await load(); setModal(null)
    } catch (e: any) { setError(e.message) } finally { setSaving(false) }
  }

  async function toggleActive(w: Waypoint) {
    await fetch(`/api/v1/waypoints/${w.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
      body: JSON.stringify({ is_active: !w.is_active }),
    })
    await load()
  }

  async function handleGeocodeAll() {
    setGeocoding(true); setGeocodeMsg('')
    try {
      const res = await fetch('/api/v1/waypoints/geocode-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      })
      const json = await res.json()
      const d = json.data
      if (d.reason) {
        setGeocodeMsg(`⚠ ${d.reason}`)
      } else {
        setGeocodeMsg(`✓ ${d.success}건 변환 완료 (실패 ${d.failed}건)`)
        await load()
      }
    } catch { setGeocodeMsg('오류가 발생했습니다') }
    finally { setGeocoding(false) }
  }

  async function handleDelete(w: Waypoint) {
    if (!confirm(`"${w.name}" 배송지를 삭제하시겠습니까?`)) return
    await api.waypoints.delete(w.id)
    setOpenMenu(null)
    await load()
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return
    setUploading(true); setUploadMsg('')
    try {
      const res = await api.waypoints.upload(file)
      setUploadMsg(`✓ ${res.created}건 등록${res.error_count ? ` (오류 ${res.error_count}건)` : ''}`)
      await load()
    } catch (err: any) { setUploadMsg(`오류: ${err.message}`) }
    finally { setUploading(false); e.target.value = '' }
  }

  const filtered = waypoints.filter(w => w.name.includes(search) || w.address.includes(search))

  return (
    <div className="min-h-screen bg-surface">
      <AdminHeader />
      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* 헤더 */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-black text-gray-800">배송지 관리</h1>
            <p className="text-sm text-gray-400 mt-0.5">총 {waypoints.length}건</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            {uploadMsg && (
              <span className={`text-xs font-medium px-3 py-1.5 rounded-lg ${uploadMsg.startsWith('✓') ? 'bg-emerald-50 text-emerald-600' : uploadMsg.startsWith('⚠') ? 'bg-amber-50 text-amber-600' : 'bg-red-50 text-red-500'}`}>
                {uploadMsg}
              </span>
            )}
            {geocodeMsg && (
              <span className={`text-xs font-medium px-3 py-1.5 rounded-lg ${geocodeMsg.startsWith('✓') ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                {geocodeMsg}
              </span>
            )}
            <button onClick={handleGeocodeAll} disabled={geocoding}
              className="flex items-center gap-2 h-10 px-4 rounded-xl border border-dashed border-emerald-400 text-emerald-600 text-sm font-semibold hover:bg-emerald-50 transition-colors disabled:opacity-50"
              title="좌표 없는 배송지 일괄 변환 (카카오 API 키 필요)">
              <Crosshair size={15} />{geocoding ? '변환 중...' : '좌표 일괄 변환'}
            </button>
            <button onClick={() => fileRef.current?.click()} disabled={uploading}
              className="flex items-center gap-2 h-10 px-4 rounded-xl border border-dashed border-brand-400 text-brand-500 text-sm font-semibold hover:bg-brand-50 transition-colors disabled:opacity-50">
              <Upload size={15} />{uploading ? '업로드 중...' : '엑셀 업로드'}
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,.csv" onChange={handleUpload} className="hidden" />
            <button onClick={openAdd}
              className="flex items-center gap-2 h-10 px-5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-bold transition-colors">
              <Plus size={16} /> 배송지 등록
            </button>
          </div>
        </div>

        {/* 검색 */}
        <div className="relative mb-5">
          <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="거래처명, 주소 검색"
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-50" />
        </div>

        {/* 목록 */}
        {loading ? (
          <div className="text-center py-20 text-gray-400">불러오는 중...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <MapPin size={40} className="mx-auto mb-3 opacity-20" />
            <p>{search ? '검색 결과가 없습니다' : '등록된 배송지가 없습니다'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" onClick={() => setOpenMenu(null)}>
            {filtered.map(w => (
              <div key={w.id} className={`bg-white rounded-2xl border p-5 transition-all ${w.is_active ? 'border-gray-100' : 'border-gray-100 opacity-50'}`}>
                <div className="flex items-start justify-between mb-2">
                  <p className="font-bold text-gray-800 text-[15px] leading-snug flex-1 pr-2">{w.name}</p>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => toggleActive(w)}>
                      {w.is_active ? <ToggleRight size={22} className="text-brand-500" /> : <ToggleLeft size={22} className="text-gray-300" />}
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-gray-400 mb-2">
                  <MapPin size={11} /><span className="truncate">{w.address}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {w.time_window_start && (
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-orange-500 bg-orange-50 px-2 py-0.5 rounded-md">
                      <Clock size={9} />{w.time_window_start.slice(0,5)}~{w.time_window_end?.slice(0,5)}
                    </span>
                  )}
                  {w.constraint?.requires_refrigeration && (
                    <span className="flex items-center gap-0.5 text-[11px] font-semibold text-blue-500 bg-blue-50 px-2 py-0.5 rounded-md">
                      <Thermometer size={9} />냉장
                    </span>
                  )}
                  {w.constraint?.requires_inspection && (
                    <span className="flex items-center gap-0.5 text-[11px] font-semibold text-purple-500 bg-purple-50 px-2 py-0.5 rounded-md">
                      <ClipboardCheck size={9} />검수
                    </span>
                  )}
                  {w.constraint?.requires_return_pickup && (
                    <span className="flex items-center gap-0.5 text-[11px] font-semibold text-orange-500 bg-orange-50 px-2 py-0.5 rounded-md">
                      <RotateCcw size={9} />반품
                    </span>
                  )}
                </div>
                <div className="relative" onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => setOpenMenu(openMenu === w.id ? null : w.id)}
                    className="w-full h-9 rounded-xl border border-gray-200 text-sm text-gray-400 hover:border-gray-300 hover:text-gray-600 flex items-center justify-center transition-colors">
                    <MoreHorizontal size={16} />
                  </button>
                  {openMenu === w.id && (
                    <div className="absolute bottom-full left-0 right-0 mb-1 bg-white rounded-xl shadow-lg border border-gray-100 py-1 z-10">
                      <button onClick={() => { openEdit(w); setOpenMenu(null) }}
                        className="w-full px-4 py-2 text-sm text-left text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                        <Pencil size={13} /> 수정
                      </button>
                      <button onClick={() => handleDelete(w)}
                        className="w-full px-4 py-2 text-sm text-left text-red-500 hover:bg-red-50 flex items-center gap-2">
                        <Trash2 size={13} /> 삭제
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* 등록/수정 모달 */}
      {modal && (
        <Modal title={modal === 'add' ? '배송지 등록' : '배송지 수정'} onClose={() => setModal(null)} size="lg">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-bold text-gray-500 mb-1.5">거래처명 *</label>
                <input {...field('name')} placeholder="강남 대리점"
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-50" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-bold text-gray-500 mb-1.5">주소 *</label>
                <input {...field('address')} placeholder="서울시 강남구 테헤란로 123"
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-50" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1.5">위도 (선택)</label>
                <input {...field('lat')} placeholder="37.5172" type="number" step="any"
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1.5">경도 (선택)</label>
                <input {...field('lng')} placeholder="127.0473" type="number" step="any"
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1.5">납품 시작</label>
                <input type="time" {...field('time_window_start')}
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1.5">납품 마감</label>
                <input type="time" {...field('time_window_end')}
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1.5">하역 시간 (분)</label>
                <input type="number" {...field('service_time_minutes')} min={1}
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1.5">하역 위치</label>
                <input {...field('unloading_location')} placeholder="1층 하역장"
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400" />
              </div>
            </div>

            {/* 제약 조건 토글 */}
            <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
              <p className="text-xs font-black text-gray-500">배송 조건</p>
              {[
                { key: 'requires_refrigeration', label: '냉장 필요' },
                { key: 'requires_inspection',    label: '검수 필요' },
                { key: 'requires_return_pickup', label: '반품 회수' },
              ].map(({ key, label }) => (
                <label key={key} className="flex items-center justify-between cursor-pointer">
                  <span className="text-sm font-semibold text-gray-700">{label}</span>
                  <div onClick={() => setForm(f => ({ ...f, [key]: !(f as any)[key] }))}
                    className={`w-11 h-6 rounded-full transition-colors flex items-center px-1 ${(form as any)[key] ? 'bg-brand-500' : 'bg-gray-200'}`}>
                    <div className={`w-4 h-4 bg-white rounded-full shadow transition-transform ${(form as any)[key] ? 'translate-x-5' : ''}`} />
                  </div>
                </label>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1.5">특이사항</label>
              <textarea {...field('special_notes')} placeholder="사전 연락 필요 등" rows={2}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400 resize-none" />
            </div>

            {error && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
            <div className="flex gap-3 pt-2">
              <button onClick={() => setModal(null)} className="flex-1 h-11 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600">취소</button>
              <button onClick={save} disabled={saving || !form.name || !form.address}
                className="flex-1 h-11 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-bold disabled:opacity-50">
                {saving ? '저장 중...' : '저장'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
