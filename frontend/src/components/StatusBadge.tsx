import type { DeliveryStatus } from '@/types'

const config: Record<DeliveryStatus, { label: string; className: string }> = {
  delivering: { label: '배송중',  className: 'bg-brand-500 text-white' },
  completed:  { label: '완료',   className: 'bg-gray-100 text-gray-500' },
  waiting:    { label: '대기중', className: 'bg-purple-100 text-purple-600' },
}

export default function StatusBadge({ status }: { status: DeliveryStatus }) {
  const { label, className } = config[status]
  return (
    <span className={`text-xs font-semibold px-2.5 py-1 rounded-md ${className}`}>
      {label}
    </span>
  )
}
