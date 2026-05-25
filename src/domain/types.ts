export type SubjectId = 'math' | 'english' | 'politics' | 'major'

export type RiskLevel = 'normal' | 'warning' | 'danger'

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error'

export type StudyTask = {
  id: string
  subject: SubjectId
  title: string
  plannedMinutes: number
  done: boolean
}

export type StudyBlock = {
  id: string
  subject: SubjectId
  taskTitle: string
  startedAt: string
  minutes: number
  note: string
}

export type DayPlan = {
  date: string
  minimumMinutes: number
  tasks: StudyTask[]
}

export type NightReview = {
  date: string
  mood: 'steady' | 'tired' | 'distracted' | 'collapsed'
  failureReasons: string
  tomorrowAdjustment: string
  submittedAt: string
}

export type DailyCompletion = {
  totalPlannedMinutes: number
  totalActualMinutes: number
  subjectActualMinutes: Record<SubjectId, number>
  plannedTaskCount: number
  completedTaskCount: number
  completionRate: number
  reachedMinimum: boolean
  riskLevel: RiskLevel
}

export type DailyRecord = {
  date: string
  plan: DayPlan
  studyBlocks: StudyBlock[]
  completion: DailyCompletion
  review?: NightReview
}

export type AppSettings = {
  owner: string
  repo: string
  branch: string
  path: string
  token: string
  passphraseHint: string
  rememberPassphrase: boolean
  reminderHour: number
  minimumMinutes: number
}

export type AppData = {
  version: 1
  settings: AppSettings
  records: Record<string, DailyRecord>
  updatedAt: string
}

export type GithubSyncConfig = {
  owner: string
  repo: string
  branch: string
  path: string
  token: string
}

export type SyncResult = {
  ok: boolean
  message: string
}
