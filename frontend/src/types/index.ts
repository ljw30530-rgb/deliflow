export type DeliveryStatus = 'delivering' | 'completed' | 'waiting'

export interface DeliveryItem {
  id: string
  orderNumber: string
  recipient: string
  address: string
  time: string
  distanceKm: number
  status: DeliveryStatus
  lat?: number
  lng?: number
  driverName?: string
  timeWindow?: string
}

export interface DashboardStats {
  delivering: number
  completed: number
  waiting: number
  total: number
}

export interface User {
  id: string
  name: string
  email: string
  companyName: string
}
