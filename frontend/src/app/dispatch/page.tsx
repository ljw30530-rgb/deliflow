'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Truck } from 'lucide-react'
import StepBar from '@/components/dispatch/StepBar'
import Step1Waypoints from '@/components/dispatch/Step1Waypoints'
import Step2Resources from '@/components/dispatch/Step2Resources'
import Step3Plans from '@/components/dispatch/Step3Plans'
import Step4Send from '@/components/dispatch/Step4Send'

export default function DispatchPage() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0])
  const [waypointIds, setWaypointIds] = useState<string[]>([])
  const [vehicleIds, setVehicleIds] = useState<string[]>([])
  const [driverIds, setDriverIds] = useState<string[]>([])
  const [selectedPlan, setSelectedPlan] = useState<any>(null)

  useEffect(() => {
    if (!localStorage.getItem('token')) router.push('/login')
  }, [router])

  function handleSelectPlan(plan: any) {
    setSelectedPlan(plan)
    setStep(4)
  }

  return (
    <div className="flex flex-col h-screen bg-surface">
      {/* 상단 헤더 */}
      <header className="bg-white border-b border-gray-100 px-8 py-4 flex items-center gap-4 shrink-0">
        <button
          onClick={() => step === 1 ? router.push('/dashboard') : setStep(s => s - 1)}
          className="w-9 h-9 rounded-xl border border-gray-200 hover:bg-gray-50 flex items-center justify-center text-gray-500 transition-colors"
        >
          <ArrowLeft size={17} />
        </button>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-brand-500 flex items-center justify-center">
            <Truck size={15} className="text-white" />
          </div>
          <div>
            <h1 className="text-[15px] font-black text-gray-800 leading-none">배차 생성</h1>
            <p className="text-[11px] text-gray-400 mt-0.5">{date} 배송</p>
          </div>
        </div>
        <div className="ml-auto">
          <StepBar current={step} />
        </div>
      </header>

      {/* 콘텐츠 */}
      <main className="flex-1 overflow-hidden px-8 py-6">
        <div className="h-full max-w-5xl mx-auto">
          {step === 1 && (
            <Step1Waypoints
              date={date}
              selectedIds={waypointIds}
              onDateChange={setDate}
              onSelectionChange={setWaypointIds}
              onNext={() => setStep(2)}
            />
          )}
          {step === 2 && (
            <Step2Resources
              selectedVehicleIds={vehicleIds}
              selectedDriverIds={driverIds}
              onVehicleChange={setVehicleIds}
              onDriverChange={setDriverIds}
              onNext={() => setStep(3)}
              onBack={() => setStep(1)}
            />
          )}
          {step === 3 && (
            <Step3Plans
              date={date}
              waypointIds={waypointIds}
              vehicleIds={vehicleIds}
              driverIds={driverIds}
              onSelect={handleSelectPlan}
              onBack={() => setStep(2)}
            />
          )}
          {step === 4 && selectedPlan && (
            <Step4Send
              plan={selectedPlan}
              date={date}
              onBack={() => setStep(3)}
              onDone={() => router.push('/dashboard')}
            />
          )}
        </div>
      </main>
    </div>
  )
}
