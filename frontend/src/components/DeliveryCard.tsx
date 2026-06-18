'use client'
import { User, MapPin, Clock, Navigation } from 'lucide-react'
import StatusBadge from './StatusBadge'
import type { DeliveryItem } from '@/types'

interface Props {
  item: DeliveryItem
  isActive?: boolean
  onClick?: () => void
}

export default function DeliveryCard({ item, isActive, onClick }: Props) {
  return (
    <div
      onClick={onClick}
      className={`
        p-4 rounded-2xl border cursor-pointer transition-all duration-150
        ${isActive
          ? 'border-brand-500 bg-brand-50 shadow-card'
          : 'border-gray-100 bg-white hover:border-brand-400 hover:shadow-card'}
      `}
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-[11px] text-gray-400 font-medium mb-0.5">주문번호</p>
          <p className="text-[15px] font-bold text-gray-800">{item.orderNumber}</p>
        </div>
        <StatusBadge status={item.status} />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-[13px] text-gray-500">
          <User size={13} className="text-gray-400 shrink-0" />
          <span>{item.recipient}</span>
        </div>
        <div className="flex items-center gap-2 text-[13px] text-gray-500">
          <MapPin size={13} className="text-gray-400 shrink-0" />
          <span className="truncate">{item.address}</span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] text-gray-500">
            <Clock size={13} className="text-gray-400 shrink-0" />
            <span>{item.time}</span>
          </div>
          {item.distanceKm > 0 && (
            <div className="flex items-center gap-1 text-[13px] font-semibold text-brand-500">
              <Navigation size={12} />
              <span>{item.distanceKm.toFixed(1)}km</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
