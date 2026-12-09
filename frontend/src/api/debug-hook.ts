import { listRows } from '@/data/local-store'
import {
  buildRoster,
  confirmTurnover,
  designateProxy,
  getDrillCase,
  getTurnoverCase,
  listDrillCases,
  listTurnoverCases,
  resolveOperator,
  revokeProxy,
  submitSignin,
} from '@/api/drill-workflow'
import { operatorValue, setOperatorValue } from '@/api/operator-state'
import type { SigninInput } from '@/domain/drill-proxy'

/**
 * 仅供本机合成验收 / 自动化试验使用的只读+办理钩子。
 * 界面操作与该钩子走同一套领域服务和落盘逻辑，不存在旁路。
 */
export interface PatrolHook {
  version: string
  getOperator: () => string
  setOperator: (value: string) => void
  roster: () => ReturnType<typeof buildRoster>
  drills: () => ReturnType<typeof listDrillCases>
  turnovers: () => ReturnType<typeof listTurnoverCases>
  getDrill: (drillNo: string) => ReturnType<typeof getDrillCase>
  getTurnover: (turnoverNo: string) => ReturnType<typeof getTurnoverCase>
  designate: (drillNo: string, proxyName: string) => ReturnType<typeof designateProxy>
  revoke: (drillNo: string) => ReturnType<typeof revokeProxy>
  submitSignin: (drillNo: string, input: SigninInput) => ReturnType<typeof submitSignin>
  confirm: (turnoverNo: string) => ReturnType<typeof confirmTurnover>
  pressureCount: () => number
}

export function installPatrolHook(): void {
  if (typeof window === 'undefined') return
  const hook: PatrolHook = {
    version: '1.0.0',
    getOperator: () => operatorValue.value,
    setOperator: (value: string) => setOperatorValue(value),
    roster: () => buildRoster(),
    drills: () => listDrillCases(),
    turnovers: () => listTurnoverCases(),
    getDrill: (no) => getDrillCase(no),
    getTurnover: (no) => getTurnoverCase(no),
    designate: (drillNo, proxyName) => designateProxy(drillNo, proxyName, resolveOperator()),
    revoke: (drillNo) => revokeProxy(drillNo, resolveOperator()),
    submitSignin: (drillNo, input) => submitSignin(drillNo, input, resolveOperator()),
    confirm: (turnoverNo) => confirmTurnover(turnoverNo, resolveOperator()),
    pressureCount: () => listRows('pressure').length,
  }
  ;(window as unknown as { __PATROL__?: PatrolHook }).__PATROL__ = hook
}
