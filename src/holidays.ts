import data from '../content/holidays.json'
export type HolidayRow = [string,string,number]
export const BUILTIN_HOLIDAYS = data as Record<string,HolidayRow[]>
