'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Truck, Eye, EyeOff } from 'lucide-react'
import { api } from '@/lib/api'

export default function RegisterPage() {
  const router = useRouter()
  const [form, setForm] = useState({
    company_name: '',
    business_number: '',
    admin_name: '',
    email: '',
    password: '',
    password_confirm: '',
  })
  const [showPw, setShowPw] = useState(false)
  const [showPwConfirm, setShowPwConfirm] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function field(key: keyof typeof form) {
    return {
      value: form[key],
      onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
        setForm(f => ({ ...f, [key]: e.target.value })),
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (form.password.length < 8) {
      setError('비밀번호는 8자 이상이어야 합니다')
      return
    }
    if (form.password !== form.password_confirm) {
      setError('비밀번호가 일치하지 않습니다')
      return
    }

    setLoading(true)
    try {
      const { access_token } = await api.auth.register({
        company_name: form.company_name,
        business_number: form.business_number,
        admin_name: form.admin_name,
        email: form.email,
        password: form.password,
      })
      localStorage.setItem('token', access_token)
      router.push('/dashboard')
    } catch (err: any) {
      setError(err.message || '회원가입 중 오류가 발생했습니다')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface px-4">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-3 mb-10">
          <div className="w-12 h-12 rounded-2xl bg-brand-500 flex items-center justify-center shadow-popup">
            <Truck size={24} className="text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-gray-800">Deliflow</h1>
            <p className="text-xs text-gray-400">스마트 배송 관리 플랫폼</p>
          </div>
        </div>

        <div className="bg-white rounded-3xl shadow-card border border-gray-100 p-8">
          <h2 className="text-xl font-bold text-gray-800 mb-1">회원가입</h2>
          <p className="text-sm text-gray-400 mb-6">배차 담당자 계정을 만들어보세요</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1.5">회사명</label>
              <input
                type="text"
                placeholder="테스트 물류"
                required
                {...field('company_name')}
                className="w-full h-12 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-50 transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1.5">사업자번호</label>
              <input
                type="text"
                placeholder="123-45-67890"
                required
                {...field('business_number')}
                className="w-full h-12 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-50 transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1.5">담당자 이름</label>
              <input
                type="text"
                placeholder="홍길동"
                required
                {...field('admin_name')}
                className="w-full h-12 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-50 transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1.5">이메일</label>
              <input
                type="email"
                placeholder="admin@company.com"
                required
                {...field('email')}
                className="w-full h-12 px-4 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-50 transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1.5">비밀번호</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  placeholder="8자 이상"
                  required
                  {...field('password')}
                  className="w-full h-12 px-4 pr-12 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-50 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1.5">비밀번호 확인</label>
              <div className="relative">
                <input
                  type={showPwConfirm ? 'text' : 'password'}
                  placeholder="비밀번호 재입력"
                  required
                  {...field('password_confirm')}
                  className="w-full h-12 px-4 pr-12 rounded-xl border border-gray-200 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-50 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPwConfirm(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPwConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white font-bold text-sm transition-colors mt-2"
            >
              {loading ? '가입 중...' : '회원가입'}
            </button>
          </form>

          <p className="text-center text-sm text-gray-400 mt-5">
            이미 계정이 있으신가요?{' '}
            <Link href="/login" className="text-brand-500 font-semibold hover:underline">
              로그인
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
