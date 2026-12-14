// 每日一图：必应中国每日壁纸存档（数据整理自 niumoo/bing-wallpaper，图片由 cn.bing.com 提供）
// 每行：YYYYMMDD|图片ID|图片说明
import rows from '../content/archive.json'
import local from './local-photos.json'
const cached = new Set(local)
export type PhotoRow = [string,string,string]
export const BUILTIN_PHOTOS = rows as PhotoRow[]
export const PHOTO_SOURCE = 'https://cdn.jsdelivr.net/gh/niumoo/bing-wallpaper@main/zh-cn/bing-wallpaper.md'

export interface DayPhoto { url: string; full: string; title: string; credit: string; date: string; exact: boolean }

export function buildIndex(rows: PhotoRow[]) {
  const byDate = new Map<string, PhotoRow>()
  const byMd = new Map<string, PhotoRow[]>()
  for (const r of rows) {
    if (!r[0] || !r[1]) continue
    byDate.set(r[0], r)
    const md = r[0].slice(4)
    const list = byMd.get(md) ?? []
    list.push(r)
    byMd.set(md, list)
  }
  for (const l of byMd.values()) l.sort((a, b) => b[0].localeCompare(a[0]))
  return { byDate, byMd }
}

export function photoFor(index: ReturnType<typeof buildIndex>, y: number, m: number, d: number): DayPhoto | null {
  const pad = (n: number) => String(n).padStart(2, '0')
  const key = `${y}${pad(m)}${pad(d)}`
  let row = index.byDate.get(key)
  let exact = !!row
  if (!row) {
    // 没有当天的图（未来日期等）：用往年同月同日的图
    let md = key.slice(4)
    if (md === '0229' && !index.byMd.has(md)) md = '0228'
    const list = index.byMd.get(md) ?? []
    row = list.find((r) => r[0] < key) ?? list[0]
    exact = false
  }
  if (!row) return null
  const m2 = row[2].match(/^(.*?)\s*\((©[^)]*)\)\s*$/)
  return {
    url: cached.has(row[1]) ? `photos/${row[1]}.jpg` : `https://cn.bing.com/th?id=OHR.${row[1]}_1080x1920.jpg`,
    full: `https://cn.bing.com/th?id=OHR.${row[1]}_UHD.jpg`,
    title: (m2 ? m2[1] : row[2]).trim(),
    credit: m2 ? m2[2] : '',
    date: row[0],
    exact,
  }
}

/** 解析存档 markdown 中的新条目 */
export function parseArchive(md: string): PhotoRow[] {
  const out: PhotoRow[] = []
  const re = /^(\d{4})-(\d\d)-(\d\d) \| \[(.*)\]\((https:\/\/[^)]*)\)/
  for (const line of md.split('\n')) {
    const m = line.trim().match(re)
    if (!m) continue
    const id = m[5].match(/id=OHR\.([^&]+?)_(UHD|1920x1080)\.jpg/)
    if (id) out.push([m[1] + m[2] + m[3], id[1], m[4].trim()])
  }
  return out
}
const offlineRows=BUILTIN_PHOTOS.filter(row=>cached.has(row[1]))
const offlineIndex=buildIndex(offlineRows)
export function offlinePhotoFor(d:Date) {
  return photoFor(offlineIndex,d.getFullYear(),d.getMonth()+1,d.getDate()) ||
    photoFor(offlineIndex,2026,12,14)
}
