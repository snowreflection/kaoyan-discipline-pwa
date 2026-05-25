import type { DailyRecord } from './types'

export const getDisciplineMessage = (record: DailyRecord, previousFailures: number): string => {
  const { completion } = record

  if (completion.riskLevel === 'danger') {
    return '今天已经进入危险区。先完成 25 分钟最小行动，再写一句真实原因。'
  }

  if (completion.riskLevel === 'warning') {
    return '现在还没到最低线。优先补最关键的一科，不要把复盘拖到深夜。'
  }

  if (previousFailures >= 2) {
    return '连续低迷刚被扳回来。今天保持稳定，比临时爆发更重要。'
  }

  return '状态正常。把今天收稳，晚上复盘时给明天少留一点混乱。'
}

export const countRecentFailures = (records: DailyRecord[], today: string): number => {
  return records
    .filter((record) => record.date < today)
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, 7)
    .reduce((count, record) => count + (record.completion.reachedMinimum ? 0 : 1), 0)
}
