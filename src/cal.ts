import {Solar} from 'lunar-javascript'
export const pad = (n: number) => String(n).padStart(2, '0')
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export const dayNumber = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)

// ---------- 农历 ----------
const DAY_CN = ['', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十']
const MONTH_CN = ['', '正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月']
const ZODIAC: Record<string, string> = { 子: '鼠', 丑: '牛', 寅: '虎', 卯: '兔', 辰: '龙', 巳: '蛇', 午: '马', 未: '羊', 申: '猴', 酉: '鸡', 戌: '狗', 亥: '猪' }

export interface Lunar { month: number; day: number; leap: boolean; monthName: string; dayName: string; yearName: string; zodiac: string }
const lunarCache = new Map<string, Lunar>()
export function lunarOf(d: Date): Lunar {
  const key = ymd(d)
  const c = lunarCache.get(key)
  if (c) return c
  // Stable civil-date conversion across WebKit and ICU versions, including 2027-02-06.
  const lunar=Solar.fromYmd(d.getFullYear(),d.getMonth()+1,d.getDate()).getLunar()
  const month=Math.abs(lunar.getMonth()),day=lunar.getDay(),leap=lunar.getMonth()<0,yearName=lunar.getYearInGanZhi()
  const term=lunar.getJieQi()
  if(term) termCache.set(key,term)
  const res: Lunar = {
    month, day, leap, yearName,
    monthName: (leap ? '闰' : '') + MONTH_CN[month],
    dayName: DAY_CN[day] ?? '',
    zodiac: ZODIAC[yearName.slice(-1)] ?? '',
  }
  lunarCache.set(key, res)
  return res
}

const termCache = new Map<string,string>()
export const solarTermOf = (d:Date) => { lunarOf(d); return termCache.get(ymd(d)) }

// ---------- 节日 ----------
const SOLAR_FEST: Record<string, string> = {
  '01-01': '元旦', '02-14': '情人节', '03-08': '妇女节', '03-12': '植树节', '04-01': '愚人节',
  '05-01': '劳动节', '05-04': '青年节', '06-01': '儿童节', '07-01': '建党节', '08-01': '建军节',
  '09-10': '教师节', '10-01': '国庆节', '12-24': '平安夜', '12-25': '圣诞节',
}
const LUNAR_FEST: Record<string, string> = {
  '1-1': '春节', '1-15': '元宵节', '2-2': '龙抬头', '5-5': '端午节', '7-7': '七夕',
  '7-15': '中元节', '8-15': '中秋节', '9-9': '重阳节', '12-8': '腊八节', '12-23': '小年',
}
export function festivalsOf(d: Date): string[] {
  const out: string[] = []
  const l = lunarOf(d)
  if (!l.leap) {
    const lf = LUNAR_FEST[`${l.month}-${l.day}`]
    if (lf) out.push(lf)
  }
  if (l.month === 12 && !l.leap) {
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)
    const ln = lunarOf(next)
    if (ln.month === 1 && ln.day === 1 && !ln.leap) out.push('除夕')
  }
  const sf = SOLAR_FEST[`${pad(d.getMonth() + 1)}-${pad(d.getDate())}`]
  if (sf) out.push(sf)
  // 母亲节：5 月第二个周日；父亲节：6 月第三个周日
  if (d.getDay() === 0) {
    if (d.getMonth() === 4 && d.getDate() > 7 && d.getDate() <= 14) out.push('母亲节')
    if (d.getMonth() === 5 && d.getDate() > 14 && d.getDate() <= 21) out.push('父亲节')
  }
  const term = solarTermOf(d)
  if (term === '清明') out.push('清明节')
  return out
}

export const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六']
export const WEEK_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
