import type { AppData, GithubSyncConfig, SyncResult } from '../domain/types'
import { decryptJson, encryptJson } from './cryptoBox'

type GithubContentResponse = {
  content: string
  sha: string
}

const githubApi = 'https://api.github.com'

const validateConfig = (config: GithubSyncConfig): string | null => {
  if (!config.owner || !config.repo || !config.branch || !config.path || !config.token) {
    return '请先填写 GitHub 仓库、分支、路径和 token'
  }

  return null
}

const decodeBase64Content = (content: string): string => {
  const clean = content.replace(/\n/g, '')
  const binary = atob(clean)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))

  return new TextDecoder().decode(bytes)
}

const encodeBase64Content = (content: string): string => {
  const bytes = new TextEncoder().encode(content)
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })

  return btoa(binary)
}

const contentUrl = (config: GithubSyncConfig) =>
  `${githubApi}/repos/${config.owner}/${config.repo}/contents/${encodeURIComponent(config.path).replace(/%2F/g, '/')}`

export const pullFromGithub = async (config: GithubSyncConfig, passphrase: string): Promise<AppData> => {
  const validation = validateConfig(config)
  if (validation) {
    throw new Error(validation)
  }

  const response = await fetch(`${contentUrl(config)}?ref=${encodeURIComponent(config.branch)}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${config.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  })

  if (response.status === 404) {
    throw new Error('GitHub 中还没有数据文件，请先上传一次')
  }

  if (!response.ok) {
    throw new Error(`GitHub 拉取失败：${response.status}`)
  }

  const remote = (await response.json()) as GithubContentResponse
  const encryptedText = decodeBase64Content(remote.content)

  return decryptJson<AppData>(encryptedText, passphrase)
}

export const pushToGithub = async (
  config: GithubSyncConfig,
  passphrase: string,
  data: AppData,
): Promise<SyncResult> => {
  const validation = validateConfig(config)
  if (validation) {
    return { ok: false, message: validation }
  }

  const encryptedText = await encryptJson(data, passphrase)
  let sha: string | undefined

  const existing = await fetch(`${contentUrl(config)}?ref=${encodeURIComponent(config.branch)}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${config.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  })

  if (existing.ok) {
    const remote = (await existing.json()) as GithubContentResponse
    sha = remote.sha
  } else if (existing.status !== 404) {
    return { ok: false, message: `GitHub 检查文件失败：${existing.status}` }
  }

  const response = await fetch(contentUrl(config), {
    method: 'PUT',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify({
      message: `sync kaoyan discipline ${data.updatedAt.slice(0, 10)}`,
      content: encodeBase64Content(encryptedText),
      branch: config.branch,
      sha,
    }),
  })

  if (!response.ok) {
    return { ok: false, message: `GitHub 上传失败：${response.status}` }
  }

  return { ok: true, message: '已加密上传到 GitHub 私有仓库' }
}
