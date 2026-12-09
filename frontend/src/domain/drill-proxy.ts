import type { EntryRow } from '@/data/types'

/**
 * 应急演练「签到代核」领域规则（纯逻辑，不碰存储）。
 *
 * 权限模型（全部为本机合成档 + 模拟经办人）：
 * - 每张演练原单（drill，登记编号即演练原号，如 YL-Q061）有且仅有一名
 *   「原负责人」（drill.负责人），只有他能在该单上指定/收回代核员，
 *   并最终在关联的班组交接原单（turnover）上点击确认。
 * - 代核员由原负责人在演练原单上逐单指定，授权按单绑定：
 *   代核员只能提交自己被指定的那一场演练的签到核对，不能办理其他原单。
 * - 代核员提交的签到签注是正式业务记录，落进关联交接单的「待确认清单」；
 *   授权收回不删除、不篡改已经在授权有效时正式提交的签注。
 * - 交接确认权只归原负责人；代核员在交接单上只有只读查看权
 *   （待办的签到依据 + 实际交接结果），不能改动交接回执。
 * - 同一张交接原单的确认只生效一次：已有回执时重复确认一律返回原回执。
 *
 * 采用策略（确认闸门）：
 * - 交接确认时，只采用「提交时授权有效、且对应授权当前仍有效」的最新签注。
 * - 若代核资格已在确认前收回（如周），其收回前的签注保留为「原签注」证据，
 *   但不能作为本次交接的采用依据；交接保持待确认并给出等待原因，
 *   由原负责人指定接替代核员（如陆）补核后再确认，最终回执采用新签注。
 */

export const DRILL_MODULE = 'drill'
export const TURNOVER_MODULE = 'turnover'

export const Q061_DRILL_NO = 'YL-Q061'
export const Q071_TURNOVER_NO = 'JJ-Q071'
export const Q062_DRILL_NO = 'YL-Q062'
export const Q062_TURNOVER_NO = 'JJ-Q062'

export type OperatorRole = 'owner' | 'proxy'

export interface Operator {
  /** 稳定身份值，如 owner:YL-Q061 / proxy:YL-Q061:周 */
  value: string
  /** 模拟经办人姓名，如 林岸 / 周 / 陆 */
  name: string
  role: OperatorRole
  /** 绑定的演练原号（负责人与代核员都绑定到具体原单） */
  drillNo: string
  /** 下拉框里的完整称呼 */
  label: string
}

export interface OperatorOption extends Operator {}

export interface ProxyGrant {
  grantId: string
  drillNo: string
  proxyId: string
  proxyName: string
  station?: string
  grantedBy: string
  grantedAt: string
  status: 'active' | 'revoked'
  revokedBy?: string
  revokedAt?: string
  revokeNote?: string
}

export type EndorsementKind = 'initial' | 'replacement'

export interface SignEndorsement {
  endorsementId: string
  drillNo: string
  proxyId: string
  proxyName: string
  grantId: string
  /** 正式提交时间（展示文本） */
  submittedAt: string
  /** 签到发生时间 */
  signInTime: string
  signInPlace?: string
  /** 签到依据（核对了哪些签到事实） */
  signInBasis: string
  /** 签到核对结论 */
  checkConclusion: string
  sequence: number
  /** initial=该单第一份签注（如周）；replacement=接替代核补核签注（如陆） */
  kind: EndorsementKind
  /** 提交瞬间授权是否有效（快照事实，不随后续收回改变） */
  grantActiveAtSubmission: boolean
  /** 被交接回执采用后回填 */
  adoptedReceiptNo?: string
  adoptedAt?: string
  adoptedBy?: string
}

export type ChecklistState =
  | 'ready'
  | 'blocked-revoked'
  | 'waiting-replacement'
  | 'missing'
  | 'adopted'

export interface ChecklistItem {
  itemId: string
  kind: 'signin-check'
  drillNo: string
  endorsementId: string
  endorser: string
  submittedAt: string
  conclusion: string
  basis: string
  state: ChecklistState
  note?: string
}

export interface HandoverResult {
  handedAt?: string
  fromTeam?: string
  toTeam?: string
  location?: string
  equipmentStatus?: string
  pendingIssues?: string
  content?: string
}

export interface TurnoverReceipt {
  receiptNo: string
  turnoverNo: string
  drillNo: string
  confirmedAt: string
  /** 实际确认人（只能是原负责人） */
  confirmer: string
  /** 实际采用的签注人 */
  endorser: string
  endorsementId: string
  endorsementSubmittedAt: string
  endorsementKind: EndorsementKind
}

export interface DrillAdoption {
  endorsementId: string
  endorser: string
  confirmedBy: string
  confirmedAt: string
  receiptNo: string
}

/** 演练原单行：在通用 EntryRow 上扩展代核领域字段（运行期存 JSON，类型层收窄）。 */
export interface DrillCaseRow extends EntryRow {
  登记编号: string
  站点?: string
  proxyGrants?: ProxyGrant[]
  endorsements?: SignEndorsement[]
  lastAdoption?: DrillAdoption | null
}

/** 班组交接原单行。 */
export interface TurnoverCaseRow extends EntryRow {
  登记编号: string
  drillNo: string
  站点?: string
  handoverResult?: HandoverResult
  checklist?: ChecklistItem[]
  waitingReason?: string
  receipt?: TurnoverReceipt | null
}

export interface WorkflowOutcome {
  ok: boolean
  message: string
  code?:
    | 'OK'
    | 'REUSED_RECEIPT'
    | 'NEED_REPLACEMENT'
    | 'NO_SIGNIN'
    | 'FORBIDDEN_OWNER_ONLY'
    | 'FORBIDDEN_PROXY_SCOPE'
    | 'FORBIDDEN_NOT_PROXY'
    | 'GRANT_ACTIVE_EXISTS'
    | 'GRANT_NOT_FOUND'
    | 'DUPLICATE_ENDORSEMENT'
    | 'NOT_FOUND'
    | 'VALIDATION'
  data?: Record<string, unknown>
}

export interface SigninInput {
  signInTime: string
  signInPlace: string
  signInBasis: string
  checkConclusion: string
}

export function asDrill(row: EntryRow): DrillCaseRow {
  return row as DrillCaseRow
}

export function asTurnover(row: EntryRow): TurnoverCaseRow {
  return row as TurnoverCaseRow
}

export function drillNoOf(drill: DrillCaseRow): string {
  return String(drill['登记编号'] ?? '')
}

export function ownerNameOf(drill: DrillCaseRow): string {
  return String(drill['负责人'] ?? '').trim()
}

export function turnoverNoOf(turnover: TurnoverCaseRow): string {
  return String(turnover['登记编号'] ?? '')
}

/** 交接单关联的演练原号：兼容本应用的 drillNo 与外部合成档可能使用的中文字段名。 */
export function turnoverDrillNo(turnover: EntryRow): string {
  const row = turnover as Partial<TurnoverCaseRow> & Record<string, unknown>
  return String(row.drillNo ?? row['关联演练原号'] ?? row['演练原号'] ?? '')
}

export function turnoverOwnerName(turnover: TurnoverCaseRow, drill?: DrillCaseRow): string {
  const fromTurnover = String(turnover['负责人'] ?? '').trim()
  if (fromTurnover) return fromTurnover
  return drill ? ownerNameOf(drill) : ''
}

export function grantsOf(drill: DrillCaseRow): ProxyGrant[] {
  return drill.proxyGrants ?? []
}

export function endorsementsOf(drill: DrillCaseRow): SignEndorsement[] {
  return [...(drill.endorsements ?? [])].sort((a, b) => a.sequence - b.sequence)
}

/** 当前有效授权（按授权记录追加顺序，取最后一条 active）。 */
export function activeGrant(drill: DrillCaseRow): ProxyGrant | undefined {
  const active = grantsOf(drill).filter((g) => g.status === 'active')
  return active[active.length - 1]
}

export function grantById(drill: DrillCaseRow, grantId: string): ProxyGrant | undefined {
  return grantsOf(drill).find((g) => g.grantId === grantId)
}

export function findLinkedTurnover(
  turnoverRows: EntryRow[],
  drillNo: string,
): TurnoverCaseRow | undefined {
  return turnoverRows
    .map(asTurnover)
    .find((t) => turnoverDrillNo(t) === drillNo)
}

export function findDrill(drillRows: EntryRow[], drillNo: string): DrillCaseRow | undefined {
  return drillRows.map(asDrill).find((d) => drillNoOf(d) === drillNo)
}

export function findTurnover(turnoverRows: EntryRow[], turnoverNo: string): TurnoverCaseRow | undefined {
  return turnoverRows.map(asTurnover).find((t) => turnoverNoOf(t) === turnoverNo)
}

/** 该经办人是否为这张演练原单的原负责人。 */
export function isOwnerOfDrill(operator: Operator | null | undefined, drill: DrillCaseRow): boolean {
  return !!operator
    && operator.role === 'owner'
    && operator.drillNo === drillNoOf(drill)
    && operator.name === ownerNameOf(drill)
}

/** 该经办人是否为这张交接单的原负责人（交接单负责人与演练原单负责人一致）。 */
export function isOwnerOfTurnover(
  operator: Operator | null | undefined,
  turnover: TurnoverCaseRow,
  drill?: DrillCaseRow,
): boolean {
  if (!operator || operator.role !== 'owner') return false
  const owner = turnoverOwnerName(turnover, drill)
  return operator.drillNo === turnoverDrillNo(turnover) && operator.name === owner
}

/** 该经办人是否为这张演练单当前有效授权的代核员。 */
export function isActiveProxyOfDrill(
  operator: Operator | null | undefined,
  drill: DrillCaseRow,
): ProxyGrant | undefined {
  if (!operator || operator.role !== 'proxy' || operator.drillNo !== drillNoOf(drill)) {
    return undefined
  }
  const grant = activeGrant(drill)
  if (grant && grant.proxyName === operator.name && grant.status === 'active') return grant
  return undefined
}

/** 该经办人是否曾是这张演练单的代核员（含已收回）。 */
export function wasProxyOfDrill(operator: Operator | null | undefined, drill: DrillCaseRow): ProxyGrant | undefined {
  if (!operator || operator.role !== 'proxy' || operator.drillNo !== drillNoOf(drill)) {
    return undefined
  }
  return grantsOf(drill)
    .filter((g) => g.proxyName === operator.name)
    .sort((a, b) => (a.grantedAt < b.grantedAt ? 1 : -1))[0]
}

/**
 * 确认闸门评估：返回本次可以采用的签注，或需要补核的原因。
 * 规则见文件头。纯函数，便于单测。
 */
export interface ConfirmDecision {
  adoptable: boolean
  endorsement?: SignEndorsement
  code: 'OK' | 'NEED_REPLACEMENT' | 'NO_SIGNIN'
  reason: string
}

export function evaluateConfirm(
  turnover: TurnoverCaseRow,
  drill: DrillCaseRow | undefined,
): ConfirmDecision {
  const drillNo = turnoverDrillNo(turnover)
  const endorsements = drill ? endorsementsOf(drill) : []

  // 选择最新一份「其授权当前仍有效」的签注。
  const adoptable = endorsements.filter((e) => {
    const grant = drill ? grantById(drill, e.grantId) : undefined
    return !!grant && grant.status === 'active'
  })
  const candidate = adoptable[adoptable.length - 1]
  if (candidate) {
    return {
      adoptable: true,
      endorsement: candidate,
      code: 'OK',
      reason: `采用${candidate.proxyName}在授权有效期间正式提交的签到签注 ${candidate.endorsementId}`,
    }
  }

  if (endorsements.length === 0) {
    return {
      adoptable: false,
      code: 'NO_SIGNIN',
      reason: `交接单 ${turnoverNoOf(turnover)} 关联的演练原单 ${drillNo} 还没有任何代核签到签注，不能确认交接；请原负责人先在 ${drillNo} 指定代核员并由其提交签到核对。`,
    }
  }

  const latest = endorsements[endorsements.length - 1]
  const latestGrant = drill ? grantById(drill, latest.grantId) : undefined
  const revokedNames = Array.from(
    new Set(
      endorsements
        .map((e) => ({ e, g: drill ? grantById(drill, e.grantId) : undefined }))
        .filter(({ g }) => g?.status === 'revoked')
        .map(({ e }) => e.proxyName),
    ),
  ).join('、') || latest.proxyName
  const revokedAt = latestGrant?.revokedAt ?? latestGrant?.grantedAt ?? ''
  return {
    adoptable: false,
    code: 'NEED_REPLACEMENT',
    reason:
      `代核员${revokedNames}的代核资格${revokedAt ? `已于 ${revokedAt} ` : '已'}收回；`
      + `其在授权有效时正式提交的签注 ${latest.endorsementId}（签注人 ${latest.proxyName}）已保留为原签注，`
      + `但不能作为本次交接的采用依据。交接单 ${turnoverNoOf(turnover)} 仍待确认，`
      + `请原负责人在演练原单 ${drillNo} 正式指定接替代核员补核签到，再办理交接确认。`,
  }
}

export function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function formatNow(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} `
    + `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
