// 日程：数据结构、自然语言解析、日期匹配
import { lunarOf, ymd, parseYmd, dayNumber, pad } from './cal'

export type Repeat = 'once' | 'yearly' | 'lunar'
export interface CalEvent {
  id: string
  title: string
  emoji: string
  repeat: Repeat
  year?: number // once 时必填
  month: number // 公历月 或 农历月
  day: number // 公历日 或 农历日
  note?: string
  createdAt?: number
}
export type Draft = Omit<CalEvent, 'id'>

export const LUNAR_MONTHS = ['', '正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月']
export const LUNAR_DAYS = ['', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十']
export const REPEAT_LABEL: Record<Repeat, string> = { once: '仅一次', yearly: '每年（公历）', lunar: '每年（农历）' }

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

export function describeDate(e: Draft) {
  if (e.repeat === 'lunar') return `农历${LUNAR_MONTHS[e.month]}${LUNAR_DAYS[e.day]}`
  if (e.repeat === 'yearly') return `每年 ${e.month}月${e.day}日`
  return `${e.year}年${e.month}月${e.day}日`
}

// ---------- 匹配 ----------
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12)
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0

export function occursOn(e: CalEvent, d: Date): boolean {
  const m = d.getMonth() + 1, dd = d.getDate(), y = d.getFullYear()
  if (e.repeat === 'once') return e.year === y && e.month === m && e.day === dd
  if (e.repeat === 'yearly') {
    if (e.month === m && e.day === dd) return true
    // 2 月 29 日在平年显示于 2 月 28 日
    return e.month === 2 && e.day === 29 && !isLeap(y) && m === 2 && dd === 28
  }
  const l = lunarOf(d)
  if (l.leap || l.month !== e.month) return false
  if (l.day === e.day) return true
  // 农历三十在小月显示于廿九
  if (e.day === 30 && l.day === 29) return lunarOf(addDays(d, 1)).day === 1
  return false
}

export function eventsOn(list: CalEvent[], d: Date) {
  return list.filter((e) => occursOn(e, d))
}

/** 下一次（含今天）发生日期；单次已过去返回原日期 */
export function nextOccurrence(e: CalEvent, today: Date): { date: Date; days: number; past: boolean } {
  if (e.repeat === 'once') {
    const date = new Date(e.year!, e.month - 1, e.day, 12)
    const days = dayNumber(date) - dayNumber(today)
    return { date, days, past: days < 0 }
  }
  if (e.repeat === 'yearly') {
    for (const y of [today.getFullYear(), today.getFullYear() + 1, today.getFullYear() + 2]) {
      let day = e.day
      if (e.month === 2 && e.day === 29 && !isLeap(y)) day = 28
      const date = new Date(y, e.month - 1, day, 12)
      const days = dayNumber(date) - dayNumber(today)
      if (days >= 0) return { date, days, past: false }
    }
  }
  for (let i = 0; i < 800; i++) {
    const d = addDays(today, i)
    if (occursOn(e, d)) return { date: d, days: i, past: false }
  }
  return { date: today, days: 0, past: false }
}

// ---------- 自然语言解析（本地规则） ----------
const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
function cnToNum(s: string): number {
  if (/^\d+$/.test(s)) return parseInt(s, 10)
  if (s === '正') return 1
  if (s === '冬') return 11
  if (s === '腊') return 12
  s = s.replace(/^初/, '').replace(/^廿/, '二十').replace(/^卅/, '三十')
  if (s === '十') return 10
  if (s.startsWith('十')) return 10 + (CN_NUM[s[1]] ?? 0)
  const m = s.match(/^([一二三四五六七八九两])十([一二三四五六七八九])?$/)
  if (m) return CN_NUM[m[1]] * 10 + (m[2] ? CN_NUM[m[2]] : 0)
  return CN_NUM[s] ?? NaN
}

export function guessEmoji(t: string) {
  const rules: [RegExp, string][] = [
    [/生日|寿/, '🎂'], [/结婚|婚礼|纪念日|恋爱|情人/, '💝'], [/聚会|聚餐|派对|团聚|家宴|年夜饭/, '🎉'],
    [/会议|开会|面试|汇报|上班|工作|项目|截止|deadline/i, '💼'], [/旅行|旅游|出差|航班|机票|高铁|火车/, '✈️'],
    [/考试|考|学习|上课|课程/, '📝'], [/医院|体检|看病|牙|复诊|疫苗/, '🏥'], [/还款|房贷|账单|缴费|工资|发薪/, '💰'],
    [/祭|忌日|扫墓/, '🕯️'], [/运动|跑步|健身|比赛|球/, '🏃'], [/演出|演唱会|电影|音乐会|话剧/, '🎬'], [/宝宝|孩子|儿子|女儿|家长会/, '👶'],
  ]
  for (const [re, e] of rules) if (re.test(t)) return e
  return '📌'
}

function cleanTitle(s: string) {
  let t = s
    .replace(/(农历|阴历|公历|阳历|每年的?|每一年的?|今年的?|明年的?)/g, '')
    .replace(/^\s*(请|麻烦)?\s*(你)?\s*(帮我|给我|替我|帮忙)?\s*((记录|记住|记|添加|加上|加|设置|设定|标记|新建|创建|提醒我?|安排)\s*(一下|下)?)?\s*/, '')
    .replace(/(这一天|那一天|这天|那天|当天)/g, '')
  t = t.replace(/^[\s,，:：是为的在有]+/, '').replace(/[\s,，。.!！~～]+$/, '')
  t = t.replace(/^(是|为)/, '').trim()
  return t
}

const LUNAR_RE = /(农历|阴历)?\s*(闰)?\s*(正|冬|腊|十一|十二|十|[一二三四五六七八九]|\d{1,2})\s*月\s*(初[一二三四五六七八九十]|二十[一二三四五六七八九]?|三十|廿[一二三四五六七八九]|卅|十[一二三四五六七八九]?|[一二三四五六七八九]|\d{1,2})\s*(日|号)?/
const YMD_RE = /(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*(日|号)?/
const MD_SLASH_RE = /(?<![\d])(\d{1,2})\s*\/\s*(\d{1,2})(?![\d])/
const REL_RE = /(大后天|后天|明天|今天)/

function parseSegment(seg: string, today: Date): Draft | null {
  const s = seg.trim()
  if (!s) return null
  const yearly = /每年|生日|纪念日|周年|忌日/.test(s)
  const explicitLunar = /农历|阴历/.test(s)
  const nextYear = /明年/.test(s)
  let draft: Partial<Draft> | null = null
  let rest = s

  let m = s.match(YMD_RE)
  if (m) {
    draft = { repeat: yearly ? 'yearly' : 'once', year: +m[1], month: +m[2], day: +m[3] }
    rest = s.replace(m[0], ' ')
  }
  if (!draft && (m = s.match(REL_RE))) {
    const off = { 今天: 0, 明天: 1, 后天: 2, 大后天: 3 }[m[1] as '今天']
    const d = addDays(today, off)
    draft = { repeat: yearly ? 'yearly' : 'once', year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }
    rest = s.replace(m[0], ' ')
  }
  if (!draft && (m = s.match(LUNAR_RE))) {
    const monthStr = m[3], dayStr = m[4]
    const month = cnToNum(monthStr), day = cnToNum(dayStr)
    const lunar = !!m[1] || /^[正冬腊]$/.test(monthStr) || /^(初|廿|卅)/.test(dayStr) || (explicitLunar)
    if (month >= 1 && month <= 12 && day >= 1 && day <= (lunar ? 30 : 31)) {
      // 年份（如“2027年5月10日”已被 YMD_RE 处理）；“今年/明年”视为单次
      const thisYear = /今年/.test(s) || nextYear
      if (lunar) draft = { repeat: 'lunar', month, day }
      else if (yearly || (!thisYear && /日$/.test(cleanTitle(s.replace(m[0], ' '))))) draft = { repeat: 'yearly', month, day }
      else {
        let y = today.getFullYear() + (nextYear ? 1 : 0)
        if (!thisYear && dayNumber(new Date(y, month - 1, day, 12)) < dayNumber(today)) y++
        draft = { repeat: 'once', year: y, month, day }
      }
      rest = s.replace(m[0], ' ')
    }
  }
  if (!draft && (m = s.match(MD_SLASH_RE))) {
    const month = +m[1], day = +m[2]
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      let y = today.getFullYear()
      if (dayNumber(new Date(y, month - 1, day, 12)) < dayNumber(today)) y++
      draft = yearly ? { repeat: 'yearly', month, day } : { repeat: 'once', year: y, month, day }
      rest = s.replace(m[0], ' ')
    }
  }
  if (!draft || !draft.month || draft.month>12 || !draft.day || draft.day<1) return null
  if (draft.repeat!=='lunar' && draft.day>new Date(draft.year??2024,draft.month,0).getDate()) return null
  const title = cleanTitle(rest) || '日程'
  return { ...(draft as Draft), title, emoji: guessEmoji(title) }
}

/** 本地解析：支持一句话多条（用 ，；。换行 分隔） */
export function parseLocal(text: string, today: Date): Draft[] {
  const segs = text.split(/[；;。\n]+|[，,](?=[^，,]*(?:\d|月|今天|明天|后天))/)
  const out: Draft[] = []
  for (const seg of segs) {
    const d = parseSegment(seg, today)
    if (d) out.push(d)
  }
  return out
}

export function normalizeDraft(d: Draft): Draft {
  const max = d.repeat === 'lunar' ? 30 : d.repeat === 'yearly' ? new Date(2024, d.month, 0).getDate() : new Date(d.year!, d.month, 0).getDate()
  return { ...d, day: Math.min(Math.max(1, d.day), max), year: d.repeat === 'once' ? d.year : undefined }
}

export const draftForDate = (d: Date): Draft => ({
  title: '', emoji: '📌', repeat: 'once', year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(),
})

export const fmtCountdown = (days: number) => (days === 0 ? '就是今天' : days === 1 ? '明天' : days === 2 ? '后天' : `还有 ${days} 天`)
export { pad, parseYmd }
