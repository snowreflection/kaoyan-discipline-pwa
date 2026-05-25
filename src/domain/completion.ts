import type { DailyCompletion, DayPlan, RiskLevel, StudyBlock, SubjectId } from './types'

const emptySubjectMinutes = (): Record<SubjectId, number> => ({
  math: 0,
  english: 0,
  politics: 0,
  major: 0,
})

const getRiskLevel = (rate: number, reachedMinimum: boolean, actualMinutes: number): RiskLevel => {
  if (actualMinutes === 0 || rate < 35) {
    return 'danger'
  }

  if (!reachedMinimum || rate < 70) {
    return 'warning'
  }

  return 'normal'
}

export const calculateCompletion = (plan: DayPlan, studyBlocks: StudyBlock[]): DailyCompletion => {
  const subjectActualMinutes = emptySubjectMinutes()
  const totalActualMinutes = studyBlocks.reduce((sum, block) => {
    subjectActualMinutes[block.subject] += block.minutes
    return sum + block.minutes
  }, 0)

  const totalPlannedMinutes = plan.tasks.reduce((sum, task) => sum + task.plannedMinutes, 0)
  const completedTaskCount = plan.tasks.filter((task) => task.done).length
  const plannedTaskCount = plan.tasks.length
  const timeRate = totalPlannedMinutes > 0 ? (totalActualMinutes / totalPlannedMinutes) * 100 : 0
  const taskRate = plannedTaskCount > 0 ? (completedTaskCount / plannedTaskCount) * 100 : 0
  const completionRate = Math.min(100, Math.round(totalPlannedMinutes > 0 ? (timeRate + taskRate) / 2 : taskRate))
  const reachedMinimum = totalActualMinutes >= plan.minimumMinutes

  return {
    totalPlannedMinutes,
    totalActualMinutes,
    subjectActualMinutes,
    plannedTaskCount,
    completedTaskCount,
    completionRate,
    reachedMinimum,
    riskLevel: getRiskLevel(completionRate, reachedMinimum, totalActualMinutes),
  }
}
