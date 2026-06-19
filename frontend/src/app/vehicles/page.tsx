'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useRef } from 'react'
import { Plus, Truck, Thermometer, Clock, ToggleLeft, ToggleRight, Pencil, Upload, MoreHorizontal, Trash2 } from 'lucide-react'
import AdminHeader from '@/components/AdminHeader'
import Modal from '@/components/Modal'
import { api } from '@/lib/api'

interface Vehicle {
  id: string; name: string; license_plate: string
  capacity_kg: number; is_refrigerated: boolean
  available_from: string; available_until: string; is_active: boolean
}

const EMPTY = { name: '', license_plate: '', capacity_kg: 1000, is_refrigerated: false, available_from: '08:00', available_until: '20:00' }

export default function VehiclesPage() {
  const router = useRouter()
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState<'add' | Vehicle | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState('')
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!localStorage.getItem('token')) { router.push('/login'); return }
    load()
  }, [router])

  async function load() {
    try {
      const data = await api.vehicles.list()
      setVehicles(data)
    } finally { setLoading(false) }
  }

  async function handleDelete(v: Vehicle) {
    if (!confirm(`"${v.name}" 차량을 삭제하시겠습니까?`)) return
    await api.vehicles.delete(v.id)
    setOpenMenu(null)
    await load()
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return
    setUploading(true); setUploadMsg('')
    try {
      const res = await api.vehicles.upload(file)
      setUploadMsg(`✓ ${res.created}건 등록${res.error_count ? ` (오류 ${res.error_count}건)` : ''}`)
      await load()
    } catch (err: any) { setUploadMsg(`오류: ${err.message}`) }
    finally { setUploading(false); e.target.value = '' }
  }

  function openAdd() { setForm(EMPTY); setError(''); setModal('add') }
  function openEdit(v: Vehicle) {
    setForm({ name: v.name, license_plate: v.license_plate, capacity_kg: v.capacity_kg, is_refrigerated: v.is_refrigerated, available_from: v.available_from.slice(0,5), available_until: v.available_until.slice(0,5) })
    setError('')
    setModal(v)
  }

  async function save() {
    setSaving(true); setError('')
    try {
      const body = { ...form, available_from: form.available_from + ':00', available_until: form.available_until + ':00' }
      if (modal === 'add') {
        await api.vehicles.create(body)
      } else {
        await fetch(`/api/v1/vehicles/${(modal as Vehicle).id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
          body: JSON.stringify(body),
        })
      }
      await load(); setModal(null)
    } catch (e: any) { setError(e.message) } finally { setSaving(false) }
  }

  async function toggleActive(v: Vehicle) {
    await fetch(`/api/v1/vehicles/${v.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
      body: JSON.stringify({ is_active: !v.is_active }),
    })
    await load()
  }

  return (
    <div className="min-h-screen bg-surface">
      <AdminHeader />
      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* 헤더 */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-black text-gray-800">차량 관리</h1>
            <p className="text-sm text-gray-400 mt-0.5">총 {vehicles.length}대</p>
          </div>
          <div className="flex items-center gap-2">
            {uploadMsg && (
              <span className={`text-xs font-medium px-3 py-1.5 rounded-lg ${uploadMsg.startsWith('✓') ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'}`}>
                {uploadMsg}
              </span>
            )}
            <a href="/api/v1/vehicles/upload/template" download
              className="text-xs text-gray-400 underline hover:text-brand-500">템플릿 다운로드</a>
            <button onClick={() => fileRef.current?.click()} disabled={uploading}
              className="flex items-center gap-2 h-10 px-4 rounded-xl border border-dashed border-brand-400 text-brand-500 text-sm font-semibold hover:bg-brand-50 transition-colors disabled:opacity-50">
              <Upload size={15} />{uploading ? '업로드 중...' : '엑셀 업로드'}
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,.csv" onChange={handleUpload} className="hidden" />
            <button onClick={openAdd}
              className="flex items-center gap-2 h-10 px-5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-bold transition-colors">
              <Plus size={16} /> 차량 등록
            </button>
          </div>
        </div>

        {/* 목록 */}
        {loading ? (
          <div className="text-center py-20 text-gray-400">불러오는 중...</div>
        ) : vehicles.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <Truck size={40} className="mx-auto mb-3 opacity-20" />
            <p>등록된 차량이 없습니다</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" onClick={() => setOpenMenu(null)}>
            {vehicles.map(v => (
              <div key={v.id} className={`bg-white rounded-2xl border p-5 transition-all ${v.is_active ? 'border-gray-100' : 'border-gray-100 opacity-50'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${v.is_refrigerated ? 'bg-blue-50' : 'bg-gray-50'}`}>
                      <Truck size={18} className={v.is_refrigerated ? 'text-blue-500' : 'text-gray-400'} />
                    </div>
                    <div>
                      <p className="font-bold text-gray-800">{v.name}</p>
                      <p className="text-xs text-gray-400">{v.license_plate}</p>
                    </div>
                  </div>
                  <button onClick={() => toggleActive(v)} className="text-gray-300 hover:text-brand-500 transition-colors">
                    {v.is_active ? <ToggleRight size={24} className="text-brand-500" /> : <ToggleLeft size={24} />}
                  </button>
                </div>

                <div className="space-y-1.5 mb-4">
                  <div className="flex items-center gap-2 text-sm text-gray-500">
                    <span className="text-gray-400">적재량</span>
                    <span className="font-semibold">{v.capacity_kg.toLocaleString()}kg</span>
                    {v.is_refrigerated && (
                      <span className="flex items-center gap-0.5 text-[11px] font-bold text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded-md ml-auto">
                        <Thermometer size={10} /> 냉장
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-500">
                    <Clock size={13} className="text-gray-300" />
                    <span>{v.available_from.slice(0,5)} ~ {v.available_until.slice(0,5)}</span>
                  </div>
                </div>

                <div className="relative" onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => setOpenMenu(openMenu === v.id ? null : v.id)}
                    className="w-full h-9 rounded-xl border border-gray-200 text-sm text-gray-400 hover:border-gray-300 hover:text-gray-600 flex items-center justify-center transition-colors">
                    <MoreHorizontal size={16} />
                  </button>
                  {openMenu === v.id && (
                    <div className="absolute bottom-full left-0 right-0 mb-1 bg-white rounded-xl shadow-lg border border-gray-100 py-1 z-10">
                      <button onClick={() => { openEdit(v); setOpenMenu(null) }}
                        className="w-full px-4 py-2 text-sm text-left text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                        <Pencil size={13} /> 수정
                      </button>
                      <button onClick={() => handleDelete(v)}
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
        <Modal title={modal === 'add' ? '차량 등록' : '차량 수정'} onClose={() => setModal(null)}>
          <div className="space-y-4">
            {[
              { label: '차량명', key: 'name', type: 'text', placeholder: '1톤 냉장차' },
              { label: '차량번호', key: 'license_plate', type: 'text', placeholder: '서울 12가 3456' },
              { label: '적재량 (kg)', key: 'capacity_kg', type: 'number', placeholder: '1000' },
            ].map(({ label, key, type, placeholder }) => (
              <div key={key}>
                <label className="block text-xs font-bold text-gray-500 mb-1.5">{label}</label>
                <input type={type} value={(form as any)[key]} placeholder={placeholder}
                  onChange={e => setForm(f => ({ ...f, [key]: type === 'number' ? Number(e.target.value) : e.target.value }))}
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-50" />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-3">
              {[{ label: '운행 시작', key: 'available_from' }, { label: '운행 종료', key: 'available_until' }].map(({ label, key }) => (
                <div key={key}>
                  <label className="block text-xs font-bold text-gray-500 mb-1.5">{label}</label>
                  <input type="time" value={(form as any)[key]}
                    onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                    className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400" />
                </div>
              ))}
            </div>
            <label className="flex items-center gap-3 cursor-pointer">
              <div onClick={() => setForm(f => ({ ...f, is_refrigerated: !f.is_refrigerated }))}
                className={`w-12 h-6 rounded-full transition-colors flex items-center px-1 ${form.is_refrigerated ? 'bg-blue-500' : 'bg-gray-200'}`}>
                <div className={`w-4 h-4 bg-white rounded-full shadow transition-transform ${form.is_refrigerated ? 'translate-x-6' : ''}`} />
              </div>
              <span className="text-sm font-semibold text-gray-700">냉장 차량</span>
            </label>
            {error && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
            <div className="flex gap-3 pt-2">
              <button onClick={() => setModal(null)} className="flex-1 h-11 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600">취소</button>
              <button onClick={save} disabled={saving} className="flex-1 h-11 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-bold disabled:opacity-50">
                {saving ? '저장 중...' : '저장'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
