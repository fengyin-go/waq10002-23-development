import { SEED_ROWS } from './seed'
import type { EntryRow } from './types'

// 本地持久化：数据放在浏览器 localStorage 里，刷新、关掉再打开都还在。
//
// 存储布局（v2）：
// - `pipeline-patrol:entries` 是早期版本的整库单键，README 与外部验收脚本可能
//   仍按这个键播种/读取（例如注入 9000 条压力历史）。它只作为引导基线被读取，
//   演练代核/交接确认等高频点击路径不再整库重写它——整库 JSON 序列化在
//   Chromium 六倍 CPU 降速下仅 9000 行就约 150ms，会突破点击响应预算。
// - `pipeline-patrol:slice:<moduleKey>` 是每个模块独立的分片，动作落盘只写
//   当前模块（演练/交接分片只有几 KB，写入耗时接近 0ms）。
// 读取优先级：模块分片 > 旧整库键 > 内置示例种子。
const STORAGE_KEY = 'pipeline-patrol:entries'
const SLICE_PREFIX = 'pipeline-patrol:slice:'
const OPERATOR_KEY = 'pipeline-patrol:operator'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function hasWindowStorage(): boolean {
  return typeof window !== 'undefined' && !!window.localStorage
}

function readMonolith(): Record<string, EntryRow[]> | null {
  if (!hasWindowStorage()) return null
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, EntryRow[]>
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function readSlice(key: string): EntryRow[] | null {
  if (!hasWindowStorage()) return null
  const raw = window.localStorage.getItem(sliceStorageKey(key))
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as EntryRow[]
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

let cache: Record<string, EntryRow[]> | null = null

function buildCache(): Record<string, EntryRow[]> {
  // 1) 内置种子（含演练代核验收合成档）。
  const base: Record<string, EntryRow[]> = clone(SEED_ROWS)

  // 2) 旧整库键 / 外部注入的合成档覆盖对应模块。
  const monolith = readMonolith()
  if (monolith) {
    for (const key of Object.keys(monolith)) {
      if (Array.isArray(monolith[key])) {
        base[key] = monolith[key]
      }
    }
  }

  // 3) 本应用各模块分片优先于引导基线（保存过的最新状态）。
  for (const key of Object.keys(base)) {
    const slice = readSlice(key)
    if (slice) {
      base[key] = slice
    }
  }

  // 首次打开：把种子整库写到文档约定的键，方便外部工具按 README 识别数据。
  if (hasWindowStorage() && !monolith) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(base))
    } catch {
      // 配额不足时忽略：分片与内存缓存仍可工作。
    }
  }
  return base
}

export function allRows(): Record<string, EntryRow[]> {
  if (cache === null) {
    cache = buildCache()
  }
  return cache
}

export function listRows(key: string): EntryRow[] {
  return allRows()[key] ?? []
}

export function saveRows(key: string, rows: EntryRow[]): void {
  const next = { ...allRows(), [key]: rows }
  cache = next
  if (!hasWindowStorage()) return
  // 快速路径：只持久化当前模块分片，避免把 9000 条无关压力历史一起序列化。
  try {
    window.localStorage.setItem(sliceStorageKey(key), JSON.stringify(rows))
    return
  } catch {
    // 分片过大（例如对 9000 行压力记录本身做动作）触发配额时，退回整库写入。
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
    window.localStorage.removeItem(sliceStorageKey(key))
  } catch {
    // 仍然失败就只保留内存态，界面本次操作不受影响。
  }
}

export function resetRows(key: string): EntryRow[] {
  const rows = clone(SEED_ROWS[key] ?? [])
  const next = { ...allRows(), [key]: rows }
  cache = next
  if (hasWindowStorage()) {
    try {
      window.localStorage.removeItem(sliceStorageKey(key))
    } catch {
      // ignore
    }
  }
  return rows
}

export function storageKey(): string {
  return STORAGE_KEY
}

export function sliceStorageKey(key: string): string {
  return `${SLICE_PREFIX}${key}`
}

// 模拟经办人身份（本机合成档，无真实登录）。
export function readOperatorValue(): string | null {
  if (!hasWindowStorage()) return null
  return window.localStorage.getItem(OPERATOR_KEY)
}

export function writeOperatorValue(value: string): void {
  if (!hasWindowStorage()) return
  try {
    window.localStorage.setItem(OPERATOR_KEY, value)
  } catch {
    // ignore
  }
}

export function operatorStorageKey(): string {
  return OPERATOR_KEY
}
