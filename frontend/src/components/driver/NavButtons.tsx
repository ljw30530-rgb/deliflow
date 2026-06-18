interface NavLinks {
  tmap?: string | null
  kakao?: string | null
  naver?: string | null
}

const APPS = [
  { key: 'tmap',  label: '티맵',    color: 'bg-blue-500' },
  { key: 'kakao', label: '카카오',  color: 'bg-yellow-400' },
  { key: 'naver', label: '네이버',  color: 'bg-green-500' },
] as const

export default function NavButtons({ links }: { links: NavLinks }) {
  const available = APPS.filter(a => links[a.key])
  if (!available.length) return (
    <p className="text-xs text-gray-400 text-center py-2">좌표 정보가 없어 길안내를 사용할 수 없습니다</p>
  )

  return (
    <div className="flex gap-2">
      {available.map(app => (
        <a
          key={app.key}
          href={links[app.key]!}
          className={`flex-1 h-11 rounded-xl ${app.color} text-white text-sm font-bold flex items-center justify-center gap-1.5 active:opacity-80`}
        >
          <span className="text-base">🗺</span>
          {app.label}
        </a>
      ))}
    </div>
  )
}
