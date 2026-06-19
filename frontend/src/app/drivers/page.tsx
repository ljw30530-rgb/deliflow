'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useRef } from 'react'
import { Plus, User, Phone, Clock, ToggleLeft, ToggleRight, Pencil, Upload, MoreHorizontal, Trash2 } from 'lucide-react'
import AdminHeader from '@/components/AdminHeader'
import Modal from '@/components/Modal'
import { api } from '@/lib/api'

interface Driver {
  id: string; name: string; phone: string
  work_start: string; work_end: string; is_active: boolean
}

const EMPTY = { name: '', phone: '', work_start: '08:00', work_end: '18:00' }

export default function DriversPage() {
  const router = useRouter()
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState<'add' | Driver | null>(null)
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
    try { setDrivers(await api.drivers.list()) } finally { setLoading(false) }
  }

  async function handleDelete(d: Driver) {
    if (!confirm(`"${d.name}" 기사를 삭제하시겠습니까?`)) return
    await api.drivers.delete(d.id)
    setOpenMenu(null)
    await load()
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return
    setUploading(true); setUploadMsg('')
    try {
      const res = await api.drivers.upload(file)
      setUploadMsg(`✓ ${res.created}건 등록${res.error_count ? ` (오류 ${res.error_count}건)` : ''}`)
      await load()
    } catch (err: any) { setUploadMsg(`오류: ${err.message}`) }
    finally { setUploading(false); e.target.value = '' }
  }

  function openAdd() { setForm(EMPTY); setError(''); setModal('add') }
  function openEdit(d: Driver) {
    setForm({ name: d.name, phone: d.phone, work_start: d.work_start.slice(0,5), work_end: d.work_end.slice(0,5) })
    setError(''); setModal(d)
  }

  async function save() {
    setSaving(true); setError('')
    try {
      const body = { ...form, work_start: form.work_start + ':00', work_end: form.work_end + ':00' }
      if (modal === 'add') {
        await api.drivers.create(body)
      } else {
        await fetch(`/api/v1/drivers/${(modal as Driver).id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
          body: JSON.stringify(body),
        })
      }
      await load(); setModal(null)
    } catch (e: any) { setError(e.message) } finally { setSaving(false) }
  }

  async function toggleActive(d: Driver) {
    await fetch(`/api/v1/drivers/${d.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
      body: JSON.stringify({ is_active: !d.is_active }),
    })
    await load()
  }

  return (
    <div className="min-h-screen bg-surface">
      <AdminHeader />
      <main className="max-w-6xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-black text-gray-800">기사 관리</h1>
            <p className="text-sm text-gray-400 mt-0.5">총 {drivers.length}명</p>
          </div>
          <div className="flex items-center gap-2">
            {uploadMsg && (
              <span className={`text-xs font-medium px-3 py-1.5 rounded-lg ${uploadMsg.startsWith('✓') ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'}`}>
                {uploadMsg}
              </span>
            )}
            <a href="/api/v1/drivers/upload/template" download
              className="text-xs text-gray-400 underline hover:text-brand-500">템플릿 다운로드</a>
            <button onClick={() => fileRef.current?.click()} disabled={uploading}
              className="flex items-center gap-2 h-10 px-4 rounded-xl border border-dashed border-brand-400 text-brand-500 text-sm font-semibold hover:bg-brand-50 transition-colors disabled:opacity-50">
              <Upload size={15} />{uploading ? '업로드 중...' : '엑셀 업로드'}
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,.csv" onChange={handleUpload} className="hidden" />
            <button onClick={openAdd}
              className="flex items-center gap-2 h-10 px-5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-bold transition-colors">
              <Plus size={16} /> 기사 등록
            </button>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-20 text-gray-400">불러오는 중...</div>
        ) : drivers.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <User size={40} className="mx-auto mb-3 opacity-20" />
            <p>등록된 기사가 없습니다</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" onClick={() => setOpenMenu(null)}>
            {drivers.map(d => (
              <div key={d.id} className={`bg-white rounded-2xl border p-5 ${d.is_active ? 'border-gray-100' : 'border-gray-100 opacity-50'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center">
                      <User size={18} className="text-brand-500" />
                    </div>
                    <div>
                      <p className="font-bold text-gray-800">{d.name}</p>
                      <div className="flex items-center gap-1 text-xs text-gray-400">
                        <Phone size={10} />{d.phone}
                      </div>
                    </div>
                  </div>
                  <button onClick={() => toggleActive(d)} className="text-gray-300 hover:text-brand-500 transition-colors">
                    {d.is_active ? <ToggleRight size={24} className="text-brand-500" /> : <ToggleLeft size={24} />}
                  </button>
                </div>

                <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
                  <Clock size={13} className="text-gray-300" />
                  <span>근무 {d.work_start.slice(0,5)} ~ {d.work_end.slice(0,5)}</span>
                </div>

                <div className="relative" onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => setOpenMenu(openMenu === d.id ? null : d.id)}
                    className="w-full h-9 rounded-xl border border-gray-200 text-sm text-gray-400 hover:border-gray-300 hover:text-gray-600 flex items-center justify-center transition-colors">
                    <MoreHorizontal size={16} />
                  </button>
                  {openMenu === d.id && (
                    <div className="absolute bottom-full left-0 right-0 mb-1 bg-white rounded-xl shadow-lg border border-gray-100 py-1 z-10">
                      <button onClick={() => { openEdit(d); setOpenMenu(null) }}
                        className="w-full px-4 py-2 text-sm text-left text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                        <Pencil size={13} /> 수정
                      </button>
                      <button onClick={() => handleDelete(d)}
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

      {modal && (
        <Modal title={modal === 'add' ? '기사 등록' : '기사 수정'} onClose={() => setModal(null)}>
          <div className="space-y-4">
            {[
              { label: '이름', key: 'name', placeholder: '홍길동' },
              { label: '연락처', key: 'phone', placeholder: '010-1234-5678' },
            ].map(({ label, key, placeholder }) => (
              <div key={key}>
                <label className="block text-xs font-bold text-gray-500 mb-1.5">{label}</label>
                <input value={(form as any)[key]} placeholder={placeholder}
                  onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-50" />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-3">
              {[{ label: '근무 시작', key: 'work_start' }, { label: '근무 종료', key: 'work_end' }].map(({ label, key }) => (
                <div key={key}>
                  <label className="block text-xs font-bold text-gray-500 mb-1.5">{label}</label>
                  <input type="time" value={(form as any)[key]}
                    onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                    className="w-full h-11 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-400" />
                </div>
              ))}
            </div>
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
