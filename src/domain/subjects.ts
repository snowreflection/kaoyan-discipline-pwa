import type { SubjectId } from './types'

export const subjects: Array<{ id: SubjectId; name: string; shortName: string }> = [
  { id: 'math', name: '数学', shortName: '数' },
  { id: 'english', name: '英语', shortName: '英' },
  { id: 'politics', name: '政治', shortName: '政' },
  { id: 'major', name: '专业课', shortName: '专' },
]

export const subjectName = (id: SubjectId) => subjects.find((subject) => subject.id === id)?.name ?? id
