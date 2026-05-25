import { useEffect, useMemo, useState } from 'react'
import { calculateCompletion } from './domain/completion'
import { countRecentFailures, getDisciplineMessage } from './domain/discipline'
import { subjectName, subjects } from './domain/subjects'
import type {
  AppData,
  DailyRecord,
  GithubSyncConfig,
  NightReview,
  StudyBlock,
  StudyTask,
  SubjectId,
  SyncStatus,
} from './domain/types'
import { createEmptyRecord, createId, todayKey } from './services/defaults'
import { pullFromGithub, pushToGithub } from './services/githubSync'
import { clearAppData, loadAppData, saveAppData } from './services/repository'
import { clearRememberedPassphrase, loadRememberedPassphrase, saveRememberedPassphrase } from './services/secrets'

type TabId = 'today' | 'review' | 'stats' | 'settings'

type TaskDraft = {
  subject: SubjectId
  title: string
  plannedMinutes: number
}

type BlockDraft = {
  subject: SubjectId
  taskTitle: string
  minutes: number
  note: string
}

const emptyTaskDraft: TaskDraft = {
  subject: 'math',
  title: '',
  plannedMinutes: 60,
}

const emptyBlockDraft: BlockDraft = {
  subject: 'math',
  taskTitle: '',
  minutes: 50,
  note: '',
}

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60

  if (hours === 0) {
    return `${rest} 分钟`
  }

  return rest === 0 ? `${hours} 小时` : `${hours} 小时 ${rest} 分钟`
}

const getGithubConfig = (data: AppData): GithubSyncConfig => ({
  owner: data.settings.owner.trim(),
  repo: data.settings.repo.trim(),
  branch: data.settings.branch.trim(),
  path: data.settings.path.trim(),
  token: data.settings.token.trim(),
})

const hasSyncConfig = (data: AppData, passphrase: string) => {
  const config = getGithubConfig(data)

  return Boolean(config.owner && config.repo && config.branch && config.path && config.token && passphrase.trim())
}

const ensureTodayRecord = (data: AppData): AppData => {
  const date = todayKey()
  if (data.records[date]) {
    return data
  }

  return {
    ...data,
    records: {
      ...data.records,
      [date]: createEmptyRecord(date, data.settings.minimumMinutes),
    },
    updatedAt: new Date().toISOString(),
  }
}

const recalculateRecord = (record: DailyRecord): DailyRecord => ({
  ...record,
  completion: calculateCompletion(record.plan, record.studyBlocks),
})

function App() {
  const [appData, setAppData] = useState<AppData | null>(null)
  const [tab, setTab] = useState<TabId>('today')
  const [taskDraft, setTaskDraft] = useState<TaskDraft>(emptyTaskDraft)
  const [blockDraft, setBlockDraft] = useState<BlockDraft>(emptyBlockDraft)
  const [reviewDraft, setReviewDraft] = useState({
    mood: 'steady' as NightReview['mood'],
    failureReasons: '',
    tomorrowAdjustment: '',
  })
  const [passphrase, setPassphrase] = useState('')
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const [notice, setNotice] = useState('本地数据会自动保存。配置 GitHub 后可加密同步。')

  useEffect(() => {
    loadAppData()
      .then((data) => {
        const hydrated = ensureTodayRecord(data)
        setAppData(hydrated)
        if (hydrated.settings.rememberPassphrase) {
          setPassphrase(loadRememberedPassphrase())
        }
        return saveAppData(hydrated)
      })
      .catch(() => {
        setNotice('本地数据库打开失败，请检查浏览器隐私模式或存储权限。')
      })
  }, [])

  const today = todayKey()
  const todayRecord = appData?.records[today]
  const allRecords = useMemo(
    () => Object.values(appData?.records ?? {}).sort((left, right) => right.date.localeCompare(left.date)),
    [appData],
  )
  const previousFailures = useMemo(() => countRecentFailures(allRecords, today), [allRecords, today])
  const disciplineMessage = todayRecord ? getDisciplineMessage(todayRecord, previousFailures) : ''
  const weeklyRecords = allRecords.slice(0, 7)
  const weeklyMinutes = weeklyRecords.reduce((sum, record) => sum + record.completion.totalActualMinutes, 0)
  const weeklyRate =
    weeklyRecords.length === 0
      ? 0
      : Math.round(weeklyRecords.reduce((sum, record) => sum + record.completion.completionRate, 0) / weeklyRecords.length)

  const persist = async (nextData: AppData, shouldSync = true) => {
    const stamped = { ...nextData, updatedAt: new Date().toISOString() }
    setAppData(stamped)
    await saveAppData(stamped)

    if (shouldSync) {
      await syncPush(stamped)
    }
  }

  const updateToday = async (updater: (record: DailyRecord) => DailyRecord) => {
    if (!appData || !todayRecord) {
      return
    }

    const nextRecord = recalculateRecord(updater(todayRecord))
    await persist({
      ...appData,
      records: {
        ...appData.records,
        [today]: nextRecord,
      },
    })
  }

  const syncPush = async (data = appData, force = false) => {
    if (!data) {
      return
    }

    if (!force && !hasSyncConfig(data, passphrase)) {
      setSyncStatus('idle')
      setNotice('已保存到本机。填好 GitHub 设置和加密口令后会自动加密同步。')
      return
    }

    if (!navigator.onLine) {
      setSyncStatus('offline')
      setNotice('当前离线，已先保存到本机，联网后再上传。')
      return
    }

    setSyncStatus('syncing')
    try {
      const result = await pushToGithub(getGithubConfig(data), passphrase, data)
      setSyncStatus(result.ok ? 'synced' : 'error')
      setNotice(result.message)
    } catch (error) {
      setSyncStatus('error')
      setNotice(error instanceof Error ? error.message : '同步失败')
    }
  }

  const saveSettingsAndUpload = async () => {
    if (!appData) {
      return
    }

    if (appData.settings.rememberPassphrase) {
      saveRememberedPassphrase(passphrase)
    } else {
      clearRememberedPassphrase()
    }

    const stamped = { ...appData, updatedAt: new Date().toISOString() }
    setAppData(stamped)
    await saveAppData(stamped)
    await syncPush(stamped, true)
  }

  const syncPull = async () => {
    if (!appData) {
      return
    }

    setSyncStatus('syncing')
    try {
      const remote = await pullFromGithub(getGithubConfig(appData), passphrase)
      const hydrated = ensureTodayRecord(remote)
      setSyncStatus('synced')
      setNotice('已从 GitHub 解密恢复数据。')
      await persist(hydrated, false)
    } catch (error) {
      setSyncStatus('error')
      setNotice(error instanceof Error ? error.message : '拉取失败')
    }
  }

  const addTask = async () => {
    if (!taskDraft.title.trim()) {
      setNotice('先写清楚任务，比如“高数强化第 3 讲例题”。')
      return
    }

    const task: StudyTask = {
      id: createId(),
      subject: taskDraft.subject,
      title: taskDraft.title.trim(),
      plannedMinutes: Math.max(1, taskDraft.plannedMinutes),
      done: false,
    }

    await updateToday((record) => ({
      ...record,
      plan: {
        ...record.plan,
        tasks: [...record.plan.tasks, task],
      },
    }))
    setTaskDraft(emptyTaskDraft)
  }

  const toggleTask = async (taskId: string) => {
    await updateToday((record) => ({
      ...record,
      plan: {
        ...record.plan,
        tasks: record.plan.tasks.map((task) => (task.id === taskId ? { ...task, done: !task.done } : task)),
      },
    }))
  }

  const addStudyBlock = async () => {
    if (!blockDraft.taskTitle.trim()) {
      setNotice('记录学习块时，至少写一句你刚刚学了什么。')
      return
    }

    const block: StudyBlock = {
      id: createId(),
      subject: blockDraft.subject,
      taskTitle: blockDraft.taskTitle.trim(),
      startedAt: new Date().toISOString(),
      minutes: Math.max(1, blockDraft.minutes),
      note: blockDraft.note.trim(),
    }

    await updateToday((record) => ({
      ...record,
      studyBlocks: [block, ...record.studyBlocks],
    }))
    setBlockDraft(emptyBlockDraft)
  }

  const saveReview = async () => {
    await updateToday((record) => ({
      ...record,
      review: {
        date: today,
        mood: reviewDraft.mood,
        failureReasons: reviewDraft.failureReasons.trim(),
        tomorrowAdjustment: reviewDraft.tomorrowAdjustment.trim(),
        submittedAt: new Date().toISOString(),
      },
    }))
    setNotice('晚复盘已保存。今天收尾，明天继续。')
  }

  const resetLocal = async () => {
    await clearAppData()
    const fresh = ensureTodayRecord({
      version: 1,
      settings: appData?.settings ?? {
        owner: '',
        repo: '',
        branch: 'main',
        path: 'data/kaoyan-discipline.encrypted.json',
        token: '',
        passphraseHint: '',
        rememberPassphrase: false,
        reminderHour: 22,
        minimumMinutes: 480,
      },
      records: {},
      updatedAt: new Date().toISOString(),
    })
    setAppData(fresh)
    await saveAppData(fresh)
    setNotice('本机学习数据已清空，GitHub 云端不会被删除。')
  }

  if (!appData || !todayRecord) {
    return <main className="app-shell loading">正在打开你的自律系统...</main>
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">考研二战</p>
          <h1>今日自律总控</h1>
        </div>
        <div className={`sync-pill ${syncStatus}`}>{syncStatus === 'idle' ? '本地' : syncStatus}</div>
      </header>

      <section className={`status-band ${todayRecord.completion.riskLevel}`}>
        <div>
          <span>完成率</span>
          <strong>{todayRecord.completion.completionRate}%</strong>
        </div>
        <div>
          <span>今日有效学习</span>
          <strong>{formatMinutes(todayRecord.completion.totalActualMinutes)}</strong>
        </div>
        <div>
          <span>最低线</span>
          <strong>{todayRecord.completion.reachedMinimum ? '已达标' : formatMinutes(todayRecord.plan.minimumMinutes)}</strong>
        </div>
      </section>

      <p className="discipline-line">{disciplineMessage}</p>

      <nav className="tabs" aria-label="主功能">
        {[
          ['today', '今日'],
          ['review', '复盘'],
          ['stats', '统计'],
          ['settings', '设置'],
        ].map(([id, label]) => (
          <button className={tab === id ? 'active' : ''} key={id} onClick={() => setTab(id as TabId)} type="button">
            {label}
          </button>
        ))}
      </nav>

      {tab === 'today' && (
        <section className="panel-grid">
          <div className="panel">
            <div className="section-title">
              <h2>早计划</h2>
              <span>{today}</span>
            </div>
            <div className="compact-form">
              <select
                value={taskDraft.subject}
                onChange={(event) => setTaskDraft({ ...taskDraft, subject: event.target.value as SubjectId })}
              >
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
              <input
                value={taskDraft.title}
                onChange={(event) => setTaskDraft({ ...taskDraft, title: event.target.value })}
                placeholder="今天必须推进的任务"
              />
              <input
                min="1"
                type="number"
                value={taskDraft.plannedMinutes}
                onChange={(event) => setTaskDraft({ ...taskDraft, plannedMinutes: Number(event.target.value) })}
              />
              <button type="button" onClick={addTask}>
                添加
              </button>
            </div>
            <div className="task-list">
              {todayRecord.plan.tasks.length === 0 && <p className="empty">先给今天立一条最低行动线。</p>}
              {todayRecord.plan.tasks.map((task) => (
                <label className="task-row" key={task.id}>
                  <input checked={task.done} onChange={() => toggleTask(task.id)} type="checkbox" />
                  <span>
                    <strong>{task.title}</strong>
                    <small>
                      {subjectName(task.subject)} · {formatMinutes(task.plannedMinutes)}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="section-title">
              <h2>学习记录</h2>
              <span>立刻记账</span>
            </div>
            <div className="compact-form block-form">
              <select
                value={blockDraft.subject}
                onChange={(event) => setBlockDraft({ ...blockDraft, subject: event.target.value as SubjectId })}
              >
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
              <input
                value={blockDraft.taskTitle}
                onChange={(event) => setBlockDraft({ ...blockDraft, taskTitle: event.target.value })}
                placeholder="刚完成了什么"
              />
              <input
                min="1"
                type="number"
                value={blockDraft.minutes}
                onChange={(event) => setBlockDraft({ ...blockDraft, minutes: Number(event.target.value) })}
              />
              <input
                value={blockDraft.note}
                onChange={(event) => setBlockDraft({ ...blockDraft, note: event.target.value })}
                placeholder="可选备注"
              />
              <button type="button" onClick={addStudyBlock}>
                记录
              </button>
            </div>
            <div className="block-list">
              {todayRecord.studyBlocks.length === 0 && <p className="empty">完成一个 25 分钟小块，就来这里落一笔。</p>}
              {todayRecord.studyBlocks.map((block) => (
                <div className="block-row" key={block.id}>
                  <strong>{block.taskTitle}</strong>
                  <span>
                    {subjectName(block.subject)} · {formatMinutes(block.minutes)}
                  </span>
                  {block.note && <small>{block.note}</small>}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {tab === 'review' && (
        <section className="panel-grid">
          <div className="panel">
            <div className="section-title">
              <h2>晚复盘</h2>
              <span>{todayRecord.review ? '已提交' : '待提交'}</span>
            </div>
            <div className="review-form">
              <label>
                今日状态
                <select
                  value={reviewDraft.mood}
                  onChange={(event) =>
                    setReviewDraft({
                      ...reviewDraft,
                      mood: event.target.value as typeof reviewDraft.mood,
                    })
                  }
                >
                  <option value="steady">稳住了</option>
                  <option value="tired">疲惫但完成</option>
                  <option value="distracted">被分心打断</option>
                  <option value="collapsed">明显失守</option>
                </select>
              </label>
              <label>
                没完成的真实原因
                <textarea
                  value={reviewDraft.failureReasons}
                  onChange={(event) => setReviewDraft({ ...reviewDraft, failureReasons: event.target.value })}
                  placeholder="不要写漂亮话，写下真正卡住你的东西。"
                />
              </label>
              <label>
                明日修正
                <textarea
                  value={reviewDraft.tomorrowAdjustment}
                  onChange={(event) => setReviewDraft({ ...reviewDraft, tomorrowAdjustment: event.target.value })}
                  placeholder="明天第一件事、删掉的诱惑、补偿的科目。"
                />
              </label>
              <button type="button" onClick={saveReview}>
                保存复盘并同步
              </button>
            </div>
          </div>
          <div className="panel">
            <div className="section-title">
              <h2>今日完成情况</h2>
              <span>{todayRecord.completion.riskLevel}</span>
            </div>
            <div className="subject-bars">
              {subjects.map((subject) => (
                <div className="subject-bar" key={subject.id}>
                  <span>{subject.name}</span>
                  <meter max={Math.max(todayRecord.plan.minimumMinutes, 1)} value={todayRecord.completion.subjectActualMinutes[subject.id]} />
                  <strong>{formatMinutes(todayRecord.completion.subjectActualMinutes[subject.id])}</strong>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {tab === 'stats' && (
        <section className="panel-grid">
          <div className="metric">
            <span>近 7 天学习</span>
            <strong>{formatMinutes(weeklyMinutes)}</strong>
          </div>
          <div className="metric">
            <span>近 7 天均完成率</span>
            <strong>{weeklyRate}%</strong>
          </div>
          <div className="metric">
            <span>近 7 天未达标</span>
            <strong>{previousFailures} 天</strong>
          </div>
          <div className="panel history">
            <div className="section-title">
              <h2>历史记录</h2>
              <span>{allRecords.length} 天</span>
            </div>
            {allRecords.map((record) => (
              <div className="history-row" key={record.date}>
                <strong>{record.date}</strong>
                <span>{formatMinutes(record.completion.totalActualMinutes)}</span>
                <span>{record.completion.completionRate}%</span>
                <span>{record.completion.reachedMinimum ? '达标' : '未达标'}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'settings' && (
        <section className="panel settings-panel">
          <div className="section-title">
            <h2>GitHub 加密同步</h2>
            <span>私库 JSON</span>
          </div>
          <div className="settings-grid">
            <label>
              Owner
              <input
                value={appData.settings.owner}
                onChange={(event) =>
                  setAppData({ ...appData, settings: { ...appData.settings, owner: event.target.value } })
                }
                placeholder="GitHub 用户名"
              />
            </label>
            <label>
              Repo
              <input
                value={appData.settings.repo}
                onChange={(event) =>
                  setAppData({ ...appData, settings: { ...appData.settings, repo: event.target.value } })
                }
                placeholder="私有仓库名"
              />
            </label>
            <label>
              Branch
              <input
                value={appData.settings.branch}
                onChange={(event) =>
                  setAppData({ ...appData, settings: { ...appData.settings, branch: event.target.value } })
                }
              />
            </label>
            <label>
              Path
              <input
                value={appData.settings.path}
                onChange={(event) =>
                  setAppData({ ...appData, settings: { ...appData.settings, path: event.target.value } })
                }
              />
            </label>
            <label>
              Fine-grained token
              <input
                type="password"
                value={appData.settings.token}
                onChange={(event) =>
                  setAppData({ ...appData, settings: { ...appData.settings, token: event.target.value } })
                }
                placeholder="只给目标私库 Contents 读写权限"
              />
            </label>
            <label>
              加密口令
              <input
                type="password"
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
                placeholder="不会上传，只用于本机加解密"
              />
            </label>
            <label className="checkbox-setting">
              <input
                checked={appData.settings.rememberPassphrase}
                onChange={(event) => {
                  const rememberPassphrase = event.target.checked
                  if (!rememberPassphrase) {
                    clearRememberedPassphrase()
                  }
                  setAppData({
                    ...appData,
                    settings: { ...appData.settings, rememberPassphrase },
                  })
                }}
                type="checkbox"
              />
              记住本机口令，下次自动填写
            </label>
            <label>
              最低学习分钟
              <input
                min="1"
                type="number"
                value={todayRecord.plan.minimumMinutes}
                onChange={(event) =>
                  updateToday((record) => ({
                    ...record,
                    plan: { ...record.plan, minimumMinutes: Number(event.target.value) },
                  }))
                }
              />
            </label>
          </div>
          <div className="button-row">
            <button type="button" onClick={saveSettingsAndUpload}>
              保存设置并上传
            </button>
            <button type="button" onClick={syncPull}>
              从 GitHub 恢复
            </button>
            <button className="ghost" type="button" onClick={resetLocal}>
              清空本机数据
            </button>
          </div>
        </section>
      )}

      <footer className="notice">{notice}</footer>
    </main>
  )
}

export default App
