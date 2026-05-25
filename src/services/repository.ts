import type { AppData } from '../domain/types'
import { createInitialData } from './defaults'

const dbName = 'kaoyan-discipline-db'
const storeName = 'app-state'
const stateKey = 'latest'

const openDatabase = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1)

    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName)
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

export const loadAppData = async (): Promise<AppData> => {
  const db = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readonly')
    const request = transaction.objectStore(storeName).get(stateKey)

    request.onsuccess = () => resolve((request.result as AppData | undefined) ?? createInitialData())
    request.onerror = () => reject(request.error)
  })
}

export const saveAppData = async (data: AppData): Promise<void> => {
  const db = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).put(data, stateKey)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
}

export const clearAppData = async (): Promise<void> => {
  const db = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).delete(stateKey)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
}
