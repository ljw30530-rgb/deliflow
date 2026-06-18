'use client'
import { useState } from 'react'
import { Send, CheckCircle, XCircle, Loader2, MessageCircle } from 'lucide-react'
import { api } from '@/lib/api'

interface Plan { id: string; name: string; strategy: string }
interface SendResult { driver_name: string; phone: string; success: boolean; channel: string | null; error: string | null }

interface Props {
  plan: Plan
  date: string
  onBack: () => void
  onDone: () => void
}

const CHANNEL_LABEL: Record<string, string> = {
  kakao: '카카오 알림톡', sms: 'SMS', 'dry-run': '테스트(dry-run)',
}

export default function Step4Send({ plan, date, onBack, onDone }: Props) {
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<SendResult[] | null>(null)
  const [selectError, setSelectError] = useState('')

  async function handleSend() {
    setLoading(true)
    setSelectError('')
    try {
      // 선택 → 발송
      await api.dispatch.select(plan.id)
      const summary = await api.dispatch.send(plan.id)
      setResults(summary.results)
    } catch (err: any) {
      setSelectError(err.message || '발송 실패')
    } finally {
      setLoading(false)
    }
  }

  const successCount = results?.filter(r => r.success).length ?? 0
  const failCount = results?.filter(r => !r.success).length ?? 0

  return (
    <div className="flex flex-col h-full items-center justify-center max-w-lg mx-auto w-full gap-6">
      {/* 선택된 배차안 요약 */}
      <div className="w-full bg-brand-50 border border-brand-100 rounded-2xl p-5">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-brand-500 flex items-center justify-center">
            <Send size={18} className="text-white" />
          </div>
          <div>
            <p className="text-xs text-brand-400 font-medium">선택된 배차안</p>
            <p className="text-base font-black text-brand-700">{plan.name}</p>
          </div>
        </div>
        <p className="text-sm text-brand-600">{date} 배송 · 기사에게 카카오 알림톡 또는 SMS로 발송됩니다</p>
      </div>

      {/* 발송 결과 */}
      {results ? (
        <div className="w-full">
          <div className="flex items-center justify-center gap-4 mb-4 text-center">
            <div className="bg-emerald-50 rounded-2xl px-6 py-3">
              <p className="text-2xl font-black text-emerald-600">{successCount}</p>
              <p className="text-xs text-emerald-500 font-medium">발송 성공</p>
            </div>
            {failCount > 0 && (
              <div className="bg-red-50 rounded-2xl px-6 py-3">
                <p className="text-2xl font-black text-red-500">{failCount}</p>
                <p className="text-xs text-red-400 font-medium">발송 실패</p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {results.map((r, i) => (
              <div key={i} className={`flex items-center gap-3 p-3.5 rounded-xl border ${r.success ? 'border-emerald-100 bg-emerald-50' : 'border-red-100 bg-red-50'}`}>
                {r.success
                  ? <CheckCircle size={18} className="text-emerald-500 shrink-0" />
                  : <XCircle size={18} className="text-red-400 shrink-0" />}
                <div className="flex-1">
                  <p className="text-sm font-bold text-gray-700">{r.driver_name}</p>
                  <p className="text-xs text-gray-400">{r.phone}</p>
                </div>
                {r.success && r.channel && (
                  <span className="text-xs font-medium text-emerald-600 bg-white border border-emerald-100 px-2 py-1 rounded-lg">
                    {CHANNEL_LABEL[r.channel] ?? r.channel}
                  </span>
                )}
                {!r.success && r.error && (
                  <span className="text-xs text-red-400">{r.error}</span>
                )}
              </div>
            ))}
          </div>

          <button onClick={onDone} className="w-full h-12 mt-5 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white font-bold transition-colors">
            대시보드로 이동
          </button>
        </div>
      ) : (
        <>
          {selectError && (
            <div className="w-full bg-red-50 border border-red-100 rounded-xl px-4 py-3 text-sm text-red-600 text-center">
              {selectError}
            </div>
          )}
          <div className="w-full flex flex-col items-center gap-2 text-center text-sm text-gray-500">
            <MessageCircle size={20} className="text-gray-300" />
            <p>기사에게 당일 배송 링크를 발송합니다.<br />
              <span className="text-xs text-gray-400">Solapi API 키 미설정 시 테스트 모드로 실행됩니다.</span>
            </p>
          </div>
          <div className="w-full flex gap-3">
            <button onClick={onBack} className="h-12 px-6 rounded-2xl border border-gray-200 text-gray-600 font-semibold hover:bg-gray-50 transition-colors">
              이전
            </button>
            <button onClick={handleSend} disabled={loading}
              className="flex-1 h-12 rounded-2xl bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white font-bold transition-colors flex items-center justify-center gap-2">
              {loading && <Loader2 size={16} className="animate-spin" />}
              {loading ? '발송 중...' : '기사 링크 발송'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
