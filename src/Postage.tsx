import type {DayPhoto} from './photos'
import {offlinePhotoFor} from './photos'
import {Heart} from 'lucide-react'
import './postage.css'

// One landscape from each month of the bundled photo archive.
const seasonal = [24, 6, 20, 16, 21, 2, 5, 7, 13, 11, 3, 7]
  .map((day, month) => offlinePhotoFor(new Date(2026, month, day, 12)))

export function MonthStamp({month}: {month: number}) {
  return <Postage photo={seasonal[month]} />
}

export function Postage({photo}: {photo?: DayPhoto | null}) {
  if (!photo) return null
  return <span className="postage" aria-hidden="true" title={[photo.title, photo.credit].join(' ')}>
    <span className="stamp-paper"><img src={photo.url} draggable={false} alt=""/></span>
    <svg className="seal" viewBox="0 0 82 42" fill="none" stroke="currentColor" strokeWidth="1">
      <circle cx="61" cy="21" r="20"/>
      <circle cx="61" cy="21" r="16.5" strokeWidth=".65"/>
      {[12,18,24,30].map(y => <path key={y} d={`M0 ${y} q 10 -6 20 0 t 20 0`} />)}
      <Heart x={53} y={13} width={16} height={16} strokeWidth={1.6} />
    </svg>
  </span>
}
