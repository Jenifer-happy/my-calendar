import { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { ChevronLeft, ChevronRight, Copy, Heart, CalendarDays, Plane, Check, MapPin, Eye, EyeOff, Maximize2, RefreshCw, Plus, Trash2, Pencil, X, Sparkles, ListTodo } from 'lucide-react'
import { QUOTES, Quote } from './quotes'
import { BUILTIN_HOLIDAYS, HolidayRow } from './holidays'
import { BUILTIN_PHOTOS, PHOTO_SOURCE, PhotoRow, buildIndex, photoFor, parseArchive } from './photos'
import {
  CalEvent, Draft, Repeat, LUNAR_MONTHS, LUNAR_DAYS, REPEAT_LABEL, newId, describeDate, eventsOn, nextOccurrence,
  parseLocal, draftForDate, fmtCountdown, normalizeDraft,
} from './events'
import { pad, ymd, parseYmd, dayNumber, lunarOf, solarTermOf, festivalsOf, WEEK_CN, WEEK_EN, MONTH_EN } from './cal'

import {storage} from './storage'
import {MonthStamp} from './Postage'
import {DailyFact} from './DailyFact'
import {ThoughtBook, ThoughtSheet, ThoughtButton, ThoughtMark} from './Thoughts'
import {offlinePhotoFor} from './photos'
const kv = () => storage

type HolidayInfo = { name: string; off: boolean }
type HolidayMap = Record<string, HolidayInfo> // key: YYYY-MM-DD

const HOLIDAY_SRC = (y: number) => `https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/${y}.json`

function rowsToMap(year: number, rows: HolidayRow[]): HolidayMap {
  const m: HolidayMap = {}
  for (const [md, name, off] of rows) m[`${year}-${md}`] = { name, off: off === 1 }
  return m
}

function quoteFor(d: Date): { q: Quote; idx: number } {
  const n = QUOTES.length
  const idx = (((dayNumber(d) * 97) % n) + n) % n
  return { q: QUOTES[idx], idx }
}

const CN_MONTHS = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']

type Tab = 'month' | 'events' | 'holidays' | 'favorites'

export default function App() {
  const [today,setToday] = useState(() => {
    const t = new Date()
    return new Date(t.getFullYear(), t.getMonth(), t.getDate(), 12)
  })
  const [selected, setSelected] = useState<Date>(today)
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() })
  const [tab, setTab] = useState<Tab>('month')
  const [holidayRows, setHolidayRows] = useState<Record<string, HolidayRow[]>>(BUILTIN_HOLIDAYS)
  const [syncState, setSyncState] = useState<Record<number, 'loading' | 'ok' | 'none' | 'error'>>({})
  const [favs, setFavs] = useState<number[]>([])
  const [copied, setCopied] = useState(false)
  const [events, setEvents] = useState<CalEvent[]>([])
  const [thoughts, setThoughts] = useState<ThoughtBook>({})
  const [writing, setWriting] = useState(false)
  const [editor, setEditor] = useState<{ drafts: Draft[]; editId?: string } | null>(null)
  const editDialog = useRef<HTMLDialogElement>(null)
  const editingEvent = !!editor
  useEffect(() => {
    if (!editingEvent) return
    const el = editDialog.current!
    el.showModal()
    el.querySelector<HTMLInputElement>('.title-in')?.focus()
    return () => el.close()
  }, [editingEvent])
  const [nlText, setNlText] = useState('')

  const [nlError, setNlError] = useState('')
  const [photoRows, setPhotoRows] = useState<PhotoRow[]>(BUILTIN_PHOTOS)
  const [photoReady, setPhotoReady] = useState<string>('')
  const [photoFailed, setPhotoFailed] = useState<string>('')
  const [peek, setPeek] = useState(false)

  // 载入收藏 & 缓存的节假日
  useEffect(() => {
    ;(async () => {
      try {
        const f = await kv()?.get('favorites')
        if (Array.isArray(f)) setFavs(f)
        const ev = await kv()?.get('events')
        if (Array.isArray(ev)) setEvents(ev)
        const book = await storage.get('thoughts')
        if (book) setThoughts(book)
        // 每日一图：内置存档之后的新图（缓存 + 在线更新）
        const lastBuiltin = BUILTIN_PHOTOS[BUILTIN_PHOTOS.length - 1][0]
        const cached = await kv()?.get('photos:extra')
        if (Array.isArray(cached) && cached.length) setPhotoRows((p) => [...p, ...cached])
        const t = new Date()
        const todayKey = `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}`
        if (todayKey > lastBuiltin && !(Array.isArray(cached) && cached.some((r: PhotoRow) => r[0] === todayKey))) {
          try {
            const res = await fetch(PHOTO_SOURCE, { cache: 'no-cache' })
            if (res.ok) {
              const extra = parseArchive(await res.text()).filter(r => r[0] > lastBuiltin && r[0] <= todayKey && /^[a-zA-Z0-9_-]+$/.test(r[1]))
              if (extra.length) {
                setPhotoRows((p) => [...p, ...extra])
                kv()?.set('photos:extra', extra)?.catch?.(() => {})
              }
            }
          } catch { /* 离线时使用往年同日图片 */ }
        }
        const list = await kv()?.list('holidays:')
        const items: any[] = Array.isArray(list) ? list : list?.items ?? list?.keys ?? []
        for (const it of items) {
          const key: string = typeof it === 'string' ? it : it?.key
          if (!key) continue
          const val = typeof it === 'object' && it?.value !== undefined ? it.value : await kv()?.get(key)
          const y = key.split(':')[1]
          if (Array.isArray(val) && val.length) setHolidayRows((p) => ({ ...p, [y]: val }))
        }
      } catch { /* ignore */ }
    })()
  }, [today])

  // 在线同步：当前查看年份 + 下一年
  const syncYear = useCallback(async (y: number, force = false) => {
    if (!force && (syncState[y] || BUILTIN_HOLIDAYS[y])) return
    setSyncState((s) => ({ ...s, [y]: 'loading' }))
    try {
      const res = await fetch(HOLIDAY_SRC(y), { cache: 'no-cache' })
      if (res.status === 404) { setSyncState((s) => ({ ...s, [y]: 'none' })); return }
      if (!res.ok) throw new Error(String(res.status))
      const data = await res.json()
      const rows: HolidayRow[] = (data.days ?? []).filter((x:any)=>typeof x.date==='string' && x.date.startsWith(String(y)+'-') && typeof x.name==='string' && typeof x.isOffDay==='boolean').map((x: any) => [String(x.date).slice(5), x.name, x.isOffDay ? 1 : 0])
      if (rows.length) {
        const crossYear = BUILTIN_HOLIDAYS[y]?.filter(([md])=>md==='12-31' && !rows.some(r=>r[0]===md)) ?? []
        rows.push(...crossYear)
        setHolidayRows((p) => ({ ...p, [String(y)]: rows }))
        kv()?.set(`holidays:${y}`, rows).catch?.(() => {})
        setSyncState((s) => ({ ...s, [y]: 'ok' }))
      } else setSyncState((s) => ({ ...s, [y]: 'none' }))
    } catch {
      setSyncState((s) => ({ ...s, [y]: 'error' }))
    }
  }, [syncState])

  useEffect(() => { if(tab === 'holidays' && !holidayRows[view.y]) syncYear(view.y) }, [view.y,tab]) // eslint-disable-line

  const holidays: HolidayMap = useMemo(() => {
    let m: HolidayMap = {}
    for (const [y, rows] of Object.entries(holidayRows)) m = { ...m, ...rowsToMap(Number(y), rows) }
    return m
  }, [holidayRows])

  const saveFavs = (next: number[]) => {
    setFavs(next)
    kv()?.set('favorites', next)?.catch?.(() => {})
  }

  const saveEvents = (next: CalEvent[]) => {
    setEvents(next)
    kv()?.set('events', next)?.catch?.(() => {})
  }
  const commitEditor = () => {
    if (!editor) return
    const valid = editor.drafts.filter((d) => d.title.trim()).map(normalizeDraft)
    if (!valid.length) return
    if (editor.editId) {
      saveEvents(events.map((e) => (e.id === editor.editId ? { ...e, ...valid[0], title: valid[0].title.trim() } : e)))
    } else {
      saveEvents([...events, ...valid.map((d) => ({ ...d, title: d.title.trim(), id: newId(), createdAt: Date.now() }))])
      const first = valid[0]
      const n = nextOccurrence({ ...first, id: 'x' }, today)
      pick(n.date)
    }
    setEditor(null)
    setNlText('')
  }
  const removeEvent = (id: string) => {
    const e = events.find((x) => x.id === id)
    if (e && !window.confirm(`删除日程「${e.title}」？`)) return
    saveEvents(events.filter((x) => x.id !== id))
  }

  // 在 Mac 本机解析，只有用户确认后才写入。
  const submitNl = () => {
    const text=nlText.trim()
    if (!text) return
    setNlError('')
    const drafts=parseLocal(text,today)
    if (!drafts.length) {
      setNlError((e) => e || '没识别出日期，请写明日期，例如「正月十五看花灯」「5月10号家庭聚会」，或点“手动添加”。')
      return
    }
    setEditor({ drafts })
  }

  // ---------- 选中日期信息 ----------
  const sel = selected
  const selKey = ymd(sel)
  const selLunar = lunarOf(sel)
  const selHoliday = holidays[selKey]
  const selFest = festivalsOf(sel)
  const selTerm = solarTermOf(sel)
  const { q, idx } = quoteFor(sel)
  const isFav = favs.includes(idx)
  const selEvents = eventsOn(events, sel)
  // 翻页方向（往后翻 / 往前翻）
  const prevSel = useRef(selKey)
  const animRef = useRef('')
  if (prevSel.current !== selKey) {
    animRef.current = selKey > prevSel.current ? 'flip-next' : 'flip-prev'
    prevSel.current = selKey
  }
  const pageAnim = animRef.current
  useEffect(() => { setPeek(false) }, [selKey])
  const photoIndex = useMemo(() => buildIndex(photoRows), [photoRows])
  const primaryPhoto = useMemo(() => photoFor(photoIndex, sel.getFullYear(), sel.getMonth() + 1, sel.getDate()), [photoIndex, selKey]) // eslint-disable-line
  const photo = primaryPhoto && primaryPhoto.url !== photoFailed ? primaryPhoto : offlinePhotoFor(sel)
  const showPhoto=!!photo
  useEffect(() => {
    const retry = () => setPhotoFailed('')
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [])
  // 预加载前后两天的图片，切换更顺滑
  useEffect(() => {
    for (const off of [-1,1,2]) {
      const d = new Date(sel.getFullYear(), sel.getMonth(), sel.getDate() + off, 12)
      const p = photoFor(photoIndex, d.getFullYear(), d.getMonth() + 1, d.getDate())
      if (p?.url.startsWith('photos/')) { const img = new Image(); img.src = p.url }
    }
  }, [selKey, photoIndex]) // eslint-disable-line

  const copyQuote = async (qq: Quote) => {
    const text = `“${qq[0]}”\n${qq[1]}\n—— ${qq[2]} / ${qq[3]}`
    try {
      const native=(window as any).webkit?.messageHandlers?.copyQuote
      if(native) native.postMessage(text)
      else await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  // Count from the start of the break, even while the break is in progress.
  const nextHoliday = useMemo(() => {
    const now = ymd(today)
    const first = Object.keys(holidays).sort().find(k => k >= now && holidays[k].off)
    if (!first) return null
    const name = holidays[first].name
    const anchor = parseYmd(first)
    const inBreak = (offset: number) => {
      const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + offset, 12)
      const h = holidays[ymd(d)]
      return h?.off && h.name === name
    }
    let before = 0, remaining = 1
    while (inBreak(-1 - before)) before++
    while (inBreak(remaining)) remaining++
    return { name, days: dayNumber(anchor) - dayNumber(today), len: before + remaining, position: before + 1 }
  }, [holidays, today])

  // ---------- 月历格子 ----------
  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1, 12)
    const offset = (first.getDay() + 6) % 7 // 周一开头
    const start = new Date(view.y, view.m, 1 - offset, 12)
    const daysInMonth = new Date(view.y, view.m + 1, 0).getDate()
    const total = offset + daysInMonth > 35 ? 42 : 35
    return Array.from({ length: total }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12))
  }, [view])

  // Only weeks with appointments need a third line. Keep all seven dates aligned.
  const { appointments, eventWeeks } = useMemo(() => {
    const appointments = cells.map((d) => eventsOn(events, d))
    const eventWeeks = new Set<number>()
    appointments.forEach((items, i) => {
      if (items.length) eventWeeks.add(Math.floor(i / 7))
    })
    return { appointments, eventWeeks }
  }, [cells, events])

  // 月份切换（带滑动方向，用于过场动画）
  const [slideDir, setSlideDir] = useState<'next' | 'prev' | null>(null)
  const goMonth = (delta: number) => {
    setSlideDir(delta > 0 ? 'next' : 'prev')
    setView((v) => {
      const d = new Date(v.y, v.m + delta, 1)
      return { y: d.getFullYear(), m: d.getMonth() }
    })
  }
  const pick = (d: Date) => {
    setSelected(d)
    if (d.getMonth() !== view.m || d.getFullYear() !== view.y) {
      setSlideDir(d.getFullYear() * 12 + d.getMonth() > view.y * 12 + view.m ? 'next' : 'prev')
      setView({ y: d.getFullYear(), m: d.getMonth() })
    }
  }

  // ---------- 滑动浏览月份 ----------
  const gridRef = useRef<HTMLDivElement>(null)
  const monthRef = useRef<HTMLDivElement>(null)
  const goMonthRef = useRef(goMonth)
  goMonthRef.current = goMonth
  const suppressClick = useRef(false)

  // 触控板双指滑动 / 鼠标滚轮
  useEffect(() => {
    const el = monthRef.current
    if (!el) return
    let acc = 0
    let locked = false
    let idle: ReturnType<typeof setTimeout> | undefined
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return // 捏合缩放
      e.preventDefault()
      clearTimeout(idle)
      idle = setTimeout(() => { locked = false; acc = 0 }, 220) // 一次手势（含惯性）结束后解锁
      if (locked) return
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return // 只响应上下滑动
      acc += e.deltaY * unit
      if (Math.abs(acc) >= 45) {
        goMonthRef.current(acc > 0 ? 1 : -1)
        locked = true
        acc = 0
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => { el.removeEventListener('wheel', onWheel); clearTimeout(idle) }
  }, [tab])

  // 鼠标拖拽 / 触摸滑动
  const drag = useRef<{ id: number; x: number; y: number; t: number; on: boolean } | null>(null)
  const setGridStyle = (tx: number, op: number, transition: string) => {
    const el = gridRef.current
    if (!el) return
    el.style.transition = transition
    el.style.transform = tx ? `translateY(${tx}px)` : ''
    el.style.opacity = op === 1 ? '' : String(op)
  }
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), on: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const g = drag.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientY - g.y, dy = e.clientX - g.x // 竖向为主轴
    if (!g.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
      g.on = true
      gridRef.current?.setPointerCapture(e.pointerId)
      gridRef.current?.classList.add('dragging')
    }
    setGridStyle(dx * 0.85, Math.max(0.35, 1 - Math.abs(dx) / 500), 'none')
  }
  const endDrag = (e: React.PointerEvent) => {
    const g = drag.current
    drag.current = null
    if (!g || !g.on) return
    gridRef.current?.classList.remove('dragging')
    suppressClick.current = true
    setTimeout(() => { suppressClick.current = false }, 0)
    const dx = e.clientY - g.y
    const v = dx / Math.max(1, performance.now() - g.t)
    const w = gridRef.current?.clientHeight ?? 500
    if (Math.abs(dx) > Math.min(90, w * 0.15) || Math.abs(v) > 0.6) {
      const sign = dx < 0 ? -1 : 1
      setGridStyle(sign * w * 0.35, 0, 'transform .16s ease-in, opacity .16s ease-in')
      setTimeout(() => { setGridStyle(0, 1, 'none'); goMonthRef.current(sign < 0 ? 1 : -1) }, 150)
    } else {
      setGridStyle(0, 1, 'transform .25s cubic-bezier(.2,.8,.2,1), opacity .25s')
    }
  }
  const goToday = () => { pick(today); setTab('month') }

  useEffect(() => {
    const tick=()=>{
      const d=new Date()
      d.setHours(12,0,0,0)
      if(ymd(d)!==ymd(today)){
        if(!editor && !writing && ymd(selected)===ymd(today) && view.m===today.getMonth() && view.y===today.getFullYear()) pick(d)
        setToday(d)
      }
    }
    const interval=setInterval(tick,30000)
    window.addEventListener('focus',tick)
    ;(window as any).calendarCommand=(action:string)=>{
      if(editor || writing || document.querySelector('dialog[open]')) return
      if(action==='thought') setWriting(true)
      if(action==='today') goToday()
      if(action==='new') setEditor({drafts:[draftForDate(sel)]})
      if(action==='events'||action==='holidays'||action==='favorites') setTab(action)
    }
    return ()=>{clearInterval(interval);window.removeEventListener('focus',tick)}
  })
  // 键盘：← → ↑ ↓ 切换日期
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (tab !== 'month' || editor || writing || e.isComposing || e.metaKey || e.altKey || e.ctrlKey) return
      const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
      const delta = map[e.key]
      if (!delta) return
      e.preventDefault()
      pick(new Date(sel.getFullYear(), sel.getMonth(), sel.getDate() + delta, 12))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // ---------- 年度放假安排 ----------
  const yearPlan = useMemo(() => {
    const rows = holidayRows[String(view.y)] ?? []
    const groups: { name: string; offs: string[]; works: string[] }[] = []
    for (const [md, name, off] of [...rows].sort((a, b) => a[0].localeCompare(b[0]))) {
      // A December New Year break belongs to the following January, not the one 11 months earlier.
      let g = groups.find((x) => x.name === name && Math.abs(Number((x.offs[0]||x.works[0]).slice(0,2))-Number(md.slice(0,2)))<=1)
      if (!g) { g = { name, offs: [], works: [] }; groups.push(g) }
      ;(off ? g.offs : g.works).push(md)
    }
    return groups.filter((g) => g.offs.length).sort((x, y) => x.offs[0].localeCompare(y.offs[0]))
  }, [holidayRows, view.y])

  const fmtMd = (md: string) => { const [m, d] = md.split('-').map(Number); return `${m}月${d}日` }
  const wk = (y: number, md: string) => '周' + WEEK_CN[parseYmd(`${y}-${md}`).getDay()]

  const dayLabel = (d: Date) => {
    const h = holidays[ymd(d)]
    const fest = festivalsOf(d)
    const l = lunarOf(d)
    if (fest.length) return { text: fest[0], cls: 'fest' }
    const t = solarTermOf(d)
    if (t) return { text: t, cls: 'term' }
    if (h?.off && h.name && !holidays[ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 12))]?.off) return { text: h.name.split('、')[0], cls: 'fest' }
    if (l.day === 1) return { text: l.monthName, cls: 'lmonth' }
    return { text: l.dayName, cls: '' }
  }

  const syncNote = syncState[view.y]
  const monthLunarSpan = useMemo(() => {
    const a = lunarOf(new Date(view.y, view.m, 1, 12)), b = lunarOf(new Date(view.y, view.m + 1, 0, 12))
    return a.monthName === b.monthName ? a.monthName : `${a.monthName} – ${b.monthName}`
  }, [view])

  return (
    <div className="app">
      {/* 左：台历页 */}
      <aside className="desk">
        <div className="desk-glass" aria-hidden="true">
          {photo && <img src={photo.url} alt="" draggable={false} />}
        </div>
        <div className="desk-clip" aria-hidden="true"><i/><i/></div>
        <div className="desk-stack" />
        <div className={`page ${peek ? 'peek' : ''} ${pageAnim}`} key={selKey}>
          <div className={`page-photo season-${sel.getMonth() + 1} ${showPhoto && photoReady === photo!.url ? 'loaded' : ''}`} onClick={() => peek && setPeek(false)}>
            {showPhoto && (
              <img
                src={photo!.url}
                alt={photo!.title}
                draggable={false}
                onLoad={() => setPhotoReady(photo!.url)}
                onError={() => { setPhotoFailed(photo!.url); setPeek(false) }}
              />
            )}
            <div className="photo-top">
              {ymd(sel) === ymd(today) && <span className="ph-pill today"><Heart size={11} fill="currentColor" aria-hidden="true" />今天</span>}
              {selHoliday && <span className={`ph-pill ${selHoliday.off ? 'off' : 'work'}`}>{selHoliday.off ? '休' : '班'} · {selHoliday.name.split('、')[0]}</span>}
            </div>
            {!showPhoto && primaryPhoto && (
              <button className="photo-retry ph-pill" onClick={() => setPhotoFailed('')}>
                <RefreshCw size={13}/>重新加载照片
              </button>
            )}
            {showPhoto && (
              <div className="photo-cap" onClick={(e) => e.stopPropagation()}>
                <MapPin size={12} />
                <span className="pc-text" title={photo!.title}>
                  {photo!.title}
                  {peek && <em>{photo!.credit}{photo!.exact ? '' : ' · 往年同日'}</em>}
                </span>
                <button className="ph-btn" title={peek ? '返回' : '只看图片'} onClick={() => setPeek((v) => !v)}>{peek ? <EyeOff size={13} /> : <Eye size={13} />}</button>
                <a className="ph-btn" title="查看高清原图" href={photo!.full} target="_blank" rel="noreferrer"><Maximize2 size={13} /></a>
              </div>
            )}
          </div>

          <div className="paper">
            <div className={`paper-quote ${q[0].length > 110 ? 'long' : q[0].length > 70 ? 'mid' : ''}`}>
              <p className="pq-en" lang="en">{q[0]}</p>
              <p className="pq-zh">{q[1]}</p>
              <p className="pq-by"><span lang="en">{q[2]}</span> · {q[3]}</p>
            </div>

            <DailyFact date={selKey} />

            {selEvents.length > 0 && (
              <div className="paper-events">
                {selEvents.map((e) => (
                  <div className="pe" key={e.id}>
                    <span>{e.emoji}</span>
                    <b>{e.title}</b>
                    {e.note && <small title={e.note}>{e.note}</small>}
                    <span className="pe-actions">
                      <button className="icon-btn" title="编辑" onClick={() => setEditor({ drafts: [{ ...e }], editId: e.id })}><Pencil size={12} /></button>
                      <button className="icon-btn" title="删除" onClick={() => removeEvent(e.id)}><Trash2 size={12} /></button>
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="paper-bottom">
              <div className={`pb-num ${selHoliday?.off ? 'off' : ''}`}>{sel.getDate()}</div>
              <div className="pb-meta">
                <div className="pb-line">{CN_MONTHS[sel.getMonth()]}<i>|</i>星期{WEEK_CN[sel.getDay()]}</div>
                <div className="pb-line">{selLunar.monthName}{selLunar.dayName}</div>
                {(selFest.length > 0 || selTerm) && (
                  <div className="pb-tags">
                    {selFest.filter((f) => f !== selHoliday?.name).map((f) => <span key={f} className="t-fest">{f}</span>)}
                    {selTerm && !selFest.includes(selTerm + '节') && <span className="t-term">{selTerm}</span>}
                  </div>
                )}
              </div>
              <div className="pb-side">
                <div className="pb-actions">
                  <ThoughtButton count={thoughts[selKey]?.length ?? 0} onClick={() => setWriting(true)} />
                  <button className="icon-btn" title={copied ? '已复制' : '复制名言'} onClick={() => copyQuote(q)}>{copied ? <Check size={14} /> : <Copy size={14} />}</button>
                  <button className={`icon-btn ${isFav ? 'fav' : ''}`} title={isFav ? '取消收藏' : '收藏名言'} onClick={() => saveFavs(isFav ? favs.filter((i) => i !== idx) : [idx, ...favs])}><Heart size={14} fill={isFav ? 'currentColor' : 'none'} /></button>
                  <button className="icon-btn" title="添加日程" onClick={() => setEditor({ drafts: [draftForDate(sel)] })}><Plus size={15} /></button>
                </div>
                {nextHoliday && (
                  <div className="pb-next" title={`${nextHoliday.name} 连休 ${nextHoliday.len} 天`}>
                    {nextHoliday.days === 0
                      ? <>{nextHoliday.name.split('、')[0]}假期 · 第 <b>{nextHoliday.position}</b> 天</>
                      : <>距{nextHoliday.name.split('、')[0]} <b>{nextHoliday.days}</b> 天</>}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* 右：月历 / 日程 / 假期安排 / 收藏 */}
      <main className="panel">
        <header className="head">
          <div className="head-title">
            {tab === 'month' && (
              <>
                <h1 title={`${view.y}年${view.m + 1}月 · 共${new Date(view.y, view.m + 1, 0).getDate()}天 · ${cells.length / 7}周`}>
                  <span className="month-name">{MONTH_EN[view.m]}</span>
                  <em>{view.y}</em>
                </h1>
                <div className="head-sub">{CN_MONTHS[view.m]}<i aria-hidden="true" />农历{monthLunarSpan}</div>
              </>
            )}
            {tab === 'events' && <><h1>Schedule</h1><div className="head-sub">我的日程 · 共 {events.length} 项</div></>}
            {tab === 'holidays' && <><h1>Holidays <em>{view.y}</em></h1><div className="head-sub">{view.y}年 中国大陆法定节假日安排</div></>}
            {tab === 'favorites' && <><h1>Favorites</h1><div className="head-sub">收藏的名言 · 共 {favs.length} 句</div></>}
          </div>
          <MonthStamp month={view.m} index={photoIndex} />
        </header>

        <div className="tab-row">
          <nav className="tabs" aria-label="日历视图">
            <button aria-pressed={tab === 'month'} className={tab === 'month' ? 'on' : ''} onClick={() => setTab('month')}><CalendarDays size={14} />月历</button>
            <button aria-pressed={tab === 'events'} className={tab === 'events' ? 'on' : ''} onClick={() => setTab('events')}><ListTodo size={14} />日程{events.length > 0 && <em>{events.length}</em>}</button>
            <button aria-pressed={tab === 'holidays'} className={tab === 'holidays' ? 'on' : ''} onClick={() => setTab('holidays')}><Plane size={14} />放假安排</button>
            <button aria-pressed={tab === 'favorites'} className={tab === 'favorites' ? 'on' : ''} onClick={() => setTab('favorites')}><Heart size={14} />收藏{favs.length > 0 && <em>{favs.length}</em>}</button>
          </nav>
          <div className="nav">
            {(tab === 'month' || tab === 'holidays') && (
              <button className="nav-btn" aria-label="上一页" onClick={() => tab === 'month' ? goMonth(-1) : setView((v) => ({ ...v, y: v.y - 1 }))}><ChevronLeft size={17} /></button>
            )}
            <button className="today-btn" onClick={goToday}>今天</button>
            {(tab === 'month' || tab === 'holidays') && (
              <button className="nav-btn" aria-label="下一页" onClick={() => tab === 'month' ? goMonth(1) : setView((v) => ({ ...v, y: v.y + 1 }))}><ChevronRight size={17} /></button>
            )}
          </div>
        </div>

        {tab === 'month' && (
          <div className="month" ref={monthRef} aria-label={`${view.y}年${view.m + 1}月，滚轮切换月份，方向键切换日期`}>
            <div className="grid head-row">
              {['周一', '周二', '周三', '周四', '周五', '周六', '周日'].map((w, i) => <div key={w} className={i >= 5 ? 'wkend' : ''}>{w}</div>)}
            </div>
            <div
              ref={gridRef}
              key={`${view.y}-${view.m}`}
              className={`grid body rows-${cells.length / 7} ${slideDir ? `slide-${slideDir}` : ''}`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onClickCapture={(e) => { if (suppressClick.current) { e.stopPropagation(); e.preventDefault() } }}
            >
              {cells.map((d, i) => {
                const k = ymd(d)
                const h = holidays[k]
                const lbl = dayLabel(d)
                const evs = appointments[i]
                const notes = thoughts[k]?.length
                const noteLabel = notes ? `${notes} 条随手记` : ''
                const other = d.getMonth() !== view.m
                const isToday = k === ymd(today)
                const weekend = d.getDay() === 0 || d.getDay() === 6
                const cls = [
                  'cell',
                  other && 'other',
                  h?.off && 'off',
                  h && !h.off && 'work',
                  !h && weekend && 'weekend',
                  isToday && 'today',
                  k === selKey && 'selected',
                ].filter(Boolean).join(' ')
                return (
                  <button key={k} className={cls} onClick={() => pick(d)}
                    aria-current={isToday ? 'date' : undefined}
                    aria-pressed={k === selKey}
                    aria-label={[`${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 星期${WEEK_CN[d.getDay()]}`, lbl.text,
                      h && (h.off ? '放假' : '调休上班'), noteLabel, ...evs.map(e=>e.title)].filter(Boolean).join('，')}
                    title={[h ? `${h.name}${h.off ? ' 放假' : ' 调休上班'}` : '', noteLabel, ...evs.map((e) => `${e.emoji} ${e.title}`)].filter(Boolean).join('\n')}>
                    <div className="c-top">
                      {noteLabel && <ThoughtMark />}
                      {isToday && (
                        <svg className="today-heart" viewBox="0 0 48 42" aria-hidden="true">
                          <path d="M24 42C22.1 42 0 28.4 0 14.2 0 6.2 5.5 0 13 0 18.1 0 21.9 2.8 24 6.7 26.1 2.8 29.9 0 35 0 42.5 0 48 6.2 48 14.2 48 28.4 25.9 42 24 42Z"/>
                        </svg>
                      )}
                      <span className="num">{d.getDate()}</span>
                      {h && <span className={`mark ${h.off ? 'm-off' : 'm-work'}`}>{h.off ? '休' : '班'}</span>}
                    </div>
                    <span className={`lbl ${lbl.cls}`}>{lbl.text}</span>
                    {eventWeeks.has(Math.floor(i / 7)) && (
                      <div className="c-evs" aria-hidden="true">
                        {evs[0] && <span className="ev-chip">{evs[0].title}</span>}
                        {evs.length > 1 && <span className="ev-more">+{evs.length - 1}</span>}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
            <div className="legend">
              <span><b className="m-off">休</b>法定放假</span>
              <span><b className="m-work">班</b>调休上班</span>
              <span><i className="dot d-fest" />节日</span>
              <span><i className="dot d-term" />节气</span>
              <span><i className="dot d-ev" />我的日程</span>
              <span className="muted">滚轮翻月 · 方向键选日</span>
            </div>
          </div>
        )}

        {tab === 'events' && (
          <div className="events-tab">
            <div className="nl-box">
              <Sparkles size={16} className="nl-icon" />
              <input
                value={nlText}
                aria-label="一句话添加日程" placeholder="试试输入「正月十五看花灯」"
                onChange={(e) => setNlText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) submitNl() }}
              />
              <button className="primary" disabled={!nlText.trim()} onClick={submitNl}>识别</button>
              <button className="ghost" onClick={() => setEditor({ drafts: [draftForDate(sel)] })}>手动添加</button>
            </div>
            {nlError && <div className="nl-error">{nlError}</div>}
            <div className="ev-list">
              {events.length === 0 && <div className="empty"><CalendarDays size={24} aria-hidden="true"/><strong>还没有日程</strong>在上方写下日期和安排，或点「手动添加」。</div>}
              {[...events]
                .map((e) => ({ e, n: nextOccurrence(e, today) }))
                .sort((a, b) => (a.n.past === b.n.past ? (a.n.past ? b.n.days - a.n.days : a.n.days - b.n.days) : a.n.past ? 1 : -1))
                .map(({ e, n }) => (
                  <div className={`ev-row ${n.past ? 'past' : ''}`} key={e.id}>
                    <span className="ev-emoji">{e.emoji}</span>
                    <button className="ev-main" onClick={() => { pick(n.date); setTab('month') }}>
                      <span className="ev-title" title={e.title}>{e.title}</span>
                      <span className="ev-sub">
                        <span className={`rep rep-${e.repeat}`}>{REPEAT_LABEL[e.repeat]}</span>
                        {describeDate(e)}
                        {e.repeat !== 'once' && ` · 下次 ${n.date.getFullYear()}年${n.date.getMonth() + 1}月${n.date.getDate()}日（周${WEEK_CN[n.date.getDay()]}）`}
                      </span>
                    </button>
                    <span className={`ev-count ${n.days === 0 && !n.past ? 'now' : ''}`}>{n.past ? '已过去' : fmtCountdown(n.days)}</span>
                    <button className="icon-btn" title="编辑" onClick={() => setEditor({ drafts: [{ ...e }], editId: e.id })}><Pencil size={14} /></button>
                    <button className="icon-btn" title="删除" onClick={() => removeEvent(e.id)}><Trash2 size={14} /></button>
                  </div>
                ))}
            </div>
          </div>
        )}

        {tab === 'holidays' && (
          <div className="plan">
            {yearPlan.length === 0 ? (
              <div className="empty">
                {syncNote === 'loading' ? '正在获取放假安排…' : `${view.y} 年的放假安排尚未发布（通常于前一年 11 月由国务院办公厅公布）。`}
              </div>
            ) : (
              yearPlan.map((g) => (
                <div className="plan-row" key={g.name+g.offs[0]}>
                  <div className="plan-name">{g.name}<span className="days">共 {g.offs.length} 天</span></div>
                  <div className="plan-body">
                    <div>
                      <span className="tag tag-off">放假</span>
                      {fmtMd(g.offs[0])}（{wk(view.y, g.offs[0])}）
                      {g.offs.length > 1 && <> 至 {fmtMd(g.offs[g.offs.length - 1])}（{wk(view.y, g.offs[g.offs.length - 1])}）</>}
                    </div>
                    {g.works.length > 0 && (
                      <div className="works">
                        <span className="tag tag-work">调休上班</span>
                        {g.works.map((w) => `${fmtMd(w)}（${wk(view.y, w)}）`).join('、')}
                      </div>
                    )}
                  </div>
                  <button className="jump" onClick={() => { pick(parseYmd(`${view.y}-${g.offs[0]}`)); setTab('month') }}>查看<ChevronRight size={14}/></button>
                </div>
              ))
            )}
            <div className="source">
              国务院办公厅节假日安排通知 · holiday-cn 整理 ·
              {syncNote === 'ok' ? '已在线同步最新数据' : syncNote === 'loading' ? '正在同步…' : syncNote === 'error' ? '在线同步失败，使用内置数据' : '使用内置数据'}
              <button className="link" onClick={() => syncYear(view.y, true)}><RefreshCw size={12} /> 刷新</button>
            </div>
          </div>
        )}

        {tab === 'favorites' && (
          <div className="favs">
            {favs.length === 0 ? (
              <div className="empty"><Heart size={24} aria-hidden="true" /><strong>还没有收藏的名言</strong>遇到喜欢的句子，点一下左侧日签上的爱心。</div>
            ) : (
              favs.map((i) => {
                const fq = QUOTES[i]
                if (!fq) return null
                return (
                  <div className="fav-card" key={i}>
                    <p className="q-en">“{fq[0]}”</p>
                    <p className="q-zh">{fq[1]}</p>
                    <div className="fav-foot">
                      <span className="q-author">{fq[2]} · {fq[3]}</span>
                      <span>
                        <button className="icon-btn" title="复制这句名言" onClick={() => copyQuote(fq)}><Copy size={14} /></button>
                        <button className="icon-btn fav" title="取消收藏这句名言" onClick={() => saveFavs(favs.filter((x) => x !== i))}><Heart size={14} fill="currentColor" /></button>
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}
      </main>

      {writing && (
        <ThoughtSheet photo={photo} date={sel} entries={thoughts[selKey] ?? []} onClose={() => setWriting(false)}
          onChange={async entries => {
            const next = { ...thoughts }
            if (entries.length) next[selKey] = entries
            else delete next[selKey]
            await storage.set('thoughts', next)
            setThoughts(next)
          }} />
      )}

      {editor && (
        <dialog ref={editDialog} className="modal" aria-labelledby="event-heading"
          onCancel={() => setEditor(null)} onClick={e => {if (e.target === e.currentTarget) setEditor(null)}}>
          <div className="modal-head">
            <b id="event-heading"><CalendarDays size={19}/>{editor.editId ? '编辑日程' : editor.drafts.length > 1 ? `确认添加 ${editor.drafts.length} 条日程` : '添加日程'}</b>
            <button className="icon-btn" aria-label="关闭日程编辑" onClick={() => setEditor(null)}><X size={16} /></button>
          </div>
          <div className="modal-body">
            {editor.drafts.map((d, i) => (
              <DraftForm
                key={i}
                draft={d}
                onChange={(nd) => setEditor((ed) => ed && { ...ed, drafts: ed.drafts.map((x, j) => (j === i ? nd : x)) })}
                onRemove={editor.drafts.length > 1 ? () => setEditor((ed) => ed && { ...ed, drafts: ed.drafts.filter((_, j) => j !== i) }) : undefined}
              />
            ))}
          </div>
          <div className="modal-foot">
            <button className="ghost" onClick={() => setEditor(null)}>取消</button>
            <button className="primary" disabled={!editor.drafts.some((d) => d.title.trim())} onClick={commitEditor}>保存</button>
          </div>
        </dialog>
      )}
    </div>
  )
}

const EMOJIS = ['📌', '🎂', '🎉', '💝', '💼', '✈️', '📝', '🏥', '💰', '🏃', '🎬', '👶', '🌸', '⭐', '🕯️']

function DraftForm({ draft, onChange, onRemove }: { draft: Draft; onChange: (d: Draft) => void; onRemove?: () => void }) {
  const set = (p: Partial<Draft>) => onChange({ ...draft, ...p })
  const setRepeat = (r: Repeat) => {
    const y = new Date().getFullYear()
    if (r === 'once') set({ repeat: r, year: draft.year ?? y, day: Math.min(draft.day, 31) })
    else if (r === 'lunar') set({ repeat: r, year: undefined, day: Math.min(draft.day, 30) })
    else set({ repeat: r, year: undefined })
  }
  const maxDay = draft.repeat === 'lunar' ? 30 : new Date(draft.year ?? 2024, draft.month, 0).getDate()
  const days = Array.from({ length: maxDay }, (_, i) => i + 1)
  return (
    <div className="draft">
      <div className="draft-row">
        <select className="emoji-sel" aria-label="日程图标" value={draft.emoji} onChange={(e) => set({ emoji: e.target.value })}>
          {(EMOJIS.includes(draft.emoji) ? EMOJIS : [draft.emoji, ...EMOJIS]).map((em) => <option key={em} value={em}>{em}</option>)}
        </select>
        <input className="title-in" aria-label="日程名称" value={draft.title} placeholder="日程名称，例如：我的生日" onChange={(e) => set({ title: e.target.value })} />
        {onRemove && <button className="icon-btn" title="移除" onClick={onRemove}><X size={15} /></button>}
      </div>
      <div className="seg">
        {(['once', 'yearly', 'lunar'] as Repeat[]).map((r) => (
          <button key={r} aria-pressed={draft.repeat === r} className={draft.repeat === r ? 'on' : ''} onClick={() => setRepeat(r)}>{REPEAT_LABEL[r]}</button>
        ))}
      </div>
      <div className="draft-row date-row">
        {draft.repeat === 'once' && (
          <select aria-label="年份" value={draft.year} onChange={(e) => set({ year: +e.target.value })}>
            {Array.from({ length: 12 }, (_, i) => new Date().getFullYear() - 2 + i).map((y) => <option key={y} value={y}>{y}年</option>)}
          </select>
        )}
        <select aria-label="月份" value={draft.month} onChange={(e) => set({ month: +e.target.value })}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>{draft.repeat === 'lunar' ? LUNAR_MONTHS[m] : `${m}月`}</option>
          ))}
        </select>
        <select aria-label="日期" value={Math.min(draft.day, maxDay)} onChange={(e) => set({ day: +e.target.value })}>
          {days.map((d) => <option key={d} value={d}>{draft.repeat === 'lunar' ? LUNAR_DAYS[d] : `${d}日`}</option>)}
        </select>
      </div>
      <input className="note-in" aria-label="备注" value={draft.note ?? ''} placeholder="备注（可选）" onChange={(e) => set({ note: e.target.value })} />
      <div className="draft-preview">将显示在：{describeDate({ ...draft, day: Math.min(draft.day, maxDay) })}</div>
    </div>
  )
}
