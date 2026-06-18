const STEPS = [
  { n: 1, label: '배송지 선택' },
  { n: 2, label: '차량·기사 선택' },
  { n: 3, label: '배차안 비교' },
  { n: 4, label: '발송 확인' },
]

export default function StepBar({ current }: { current: number }) {
  return (
    <div className="flex items-center gap-0">
      {STEPS.map((s, i) => (
        <div key={s.n} className="flex items-center">
          <div className="flex items-center gap-2.5">
            <div className={`
              w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0
              ${current === s.n ? 'bg-brand-500 text-white shadow-sm' :
                current > s.n  ? 'bg-brand-100 text-brand-500' :
                                 'bg-gray-100 text-gray-400'}
            `}>
              {current > s.n ? '✓' : s.n}
            </div>
            <span className={`text-sm font-semibold whitespace-nowrap
              ${current === s.n ? 'text-brand-500' :
                current > s.n  ? 'text-brand-400' : 'text-gray-400'}
            `}>
              {s.label}
            </span>
          </div>
          {i < STEPS.length - 1 && (
            <div className={`w-12 h-px mx-3 ${current > s.n ? 'bg-brand-300' : 'bg-gray-200'}`} />
          )}
        </div>
      ))}
    </div>
  )
}
