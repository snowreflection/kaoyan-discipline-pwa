import { calculateCompletion } from '../domain/completion'
import type { AppData, AppSettings, DailyRecord, DayPlan } from '../domain/types'

export const todayKey = () => {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

export const createId = () => crypto.randomUUID()

export const defaultSettings: AppSettings = {
  owner: 'snowreflection',
  repo: 'kaoyan-discipline-data',
  branch: 'main',
  path: 'data/kaoyan-discipline.encrypted.json',
  token: '',
  passphraseHint: '',
  rememberPassphrase: false,
  reminderHour: 22,
  minimumMinutes: 480,
}

export const createEmptyPlan = (date: string, minimumMinutes = defaultSettings.minimumMinutes): DayPlan => ({
  date,
  minimumMinutes,
  tasks: [],
})

export const createEmptyRecord = (date: string, minimumMinutes = defaultSettings.minimumMinutes): DailyRecord => {
  const plan = createEmptyPlan(date, minimumMinutes)

  return {
    date,
    plan,
    studyBlocks: [],
    completion: calculateCompletion(plan, []),
  }
}

export const createInitialData = (): AppData => {
  const date = todayKey()
  const record = createEmptyRecord(date)

  return {
    version: 1,
    settings: defaultSettings,
    records: {
      [date]: record,
    },
    updatedAt: new Date().toISOString(),
  }
}
