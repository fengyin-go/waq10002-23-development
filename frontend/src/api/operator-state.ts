import { ref } from 'vue'
import { readOperatorValue, writeOperatorValue } from '@/data/local-store'

/**
 * 模拟经办人上下文。本机合成档没有真实登录，用一个全局「当前经办人」表示
 * 正在以谁的身份办理：原负责人（有指定/收回代核员、确认交接权限）或
 * 某张演练单的代核员（只能提交该单签到核对、在交接单只读）。
 *
 * 取值形式：`owner:<演练原号>` 或 `proxy:<演练原号>:<姓名>`；
 * 也兼容直接存姓名（如 `周`），解析时按花名册匹配。
 * 初始值优先级：URL `?operator=` / `?as=` > localStorage > 默认 YL-Q061 原负责人。
 */
export const DEFAULT_OPERATOR_VALUE = 'owner:YL-Q061'

function initialOperatorValue(): string {
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search)
      const fromUrl = params.get('operator') ?? params.get('as')
      if (fromUrl && fromUrl.trim()) return fromUrl.trim()
    } catch {
      // ignore
    }
  }
  return readOperatorValue() ?? DEFAULT_OPERATOR_VALUE
}

export const operatorValue = ref<string>(initialOperatorValue())

/** 工作流数据发生变化时自增，供经办人选择器刷新花名册（如新指定的代核员）。 */
export const workflowTick = ref(0)

export function bumpWorkflow(): void {
  workflowTick.value += 1
}

export function setOperatorValue(value: string): void {
  const next = value.trim() || DEFAULT_OPERATOR_VALUE
  operatorValue.value = next
  writeOperatorValue(next)
}
