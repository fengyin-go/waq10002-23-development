import { listRows, saveRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'
import {
  DRILL_MODULE,
  TURNOVER_MODULE,
  activeGrant,
  endorsementsOf,
  evaluateConfirm,
  findDrill,
  findLinkedTurnover,
  findTurnover,
  formatNow,
  isOwnerOfDrill,
  isOwnerOfTurnover,
  isActiveProxyOfDrill,
  turnoverDrillNo,
  type DrillCaseRow,
  type Operator,
  type OperatorOption,
  type ProxyGrant,
  type SignEndorsement,
  type SigninInput,
  type TurnoverCaseRow,
  type WorkflowOutcome,
} from '@/domain/drill-proxy'
import { operatorValue } from './operator-state'

// ---------------------------------------------------------------------------
// 查询
// ---------------------------------------------------------------------------

export function listDrillCases(): DrillCaseRow[] {
  return listRows(DRILL_MODULE).map((row) => row as DrillCaseRow)
}

export function listTurnoverCases(): TurnoverCaseRow[] {
  return listRows(TURNOVER_MODULE).map((row) => row as TurnoverCaseRow)
}

export function getDrillCase(drillNo: string): DrillCaseRow | undefined {
  return findDrill(listRows(DRILL_MODULE), drillNo)
}

export function getTurnoverCase(turnoverNo: string): TurnoverCaseRow | undefined {
  return findTurnover(listRows(TURNOVER_MODULE), turnoverNo)
}

/** 模拟经办人花名册：所有演练原单的原负责人 + 各单授权过的代核员 + 待指定的陆。 */
export function buildRoster(): OperatorOption[] {
  const options: OperatorOption[] = []
  const seen = new Set<string>()
  const push = (op: OperatorOption) => {
    if (!seen.has(op.value)) {
      seen.add(op.value)
      options.push(op)
    }
  }
  for (const drill of listDrillCases()) {
    const no = String(drill['登记编号'] ?? '')
    const owner = String(drill['负责人'] ?? '').trim()
    const station = String(drill['站点'] ?? '').trim()
    if (no && owner) {
      push({
        value: `owner:${no}`,
        name: owner,
        role: 'owner',
        drillNo: no,
        label: `${station ? `${station} · ` : ''}${no} 原负责人「${owner}」（确认交接权限）`,
      })
    }
    for (const grant of drill.proxyGrants ?? []) {
      push({
        value: grant.proxyId.startsWith('proxy:') ? grant.proxyId : `proxy:${no}:${grant.proxyName}`,
        name: grant.proxyName,
        role: 'proxy',
        drillNo: no,
        label: `${station ? `${station} · ` : ''}${no} 代核员「${grant.proxyName}」（${grant.status === 'active' ? '授权有效' : '资格已收回'}，仅本单签到核对）`,
      })
    }
  }
  // 任务剧本里的接替代核员陆：在正式指定前也出现在模拟经办人列表中，
  // 但未授权时任何办理都会被服务层拒绝。
  push({
    value: 'proxy:YL-Q061:陆',
    name: '陆',
    role: 'proxy',
    drillNo: 'YL-Q061',
    label: '北站 · YL-Q061 接替代核员「陆」（待原负责人正式指定）',
  })
  return options
}

/** 把当前 operatorValue（稳定值或姓名）解析成 Operator。 */
export function resolveOperator(value: string | null | undefined = operatorValue.value): Operator | null {
  const raw = (value ?? '').trim()
  if (!raw) return null
  const roster = buildRoster()
  const exact = roster.find((o) => o.value === raw)
  if (exact) return { ...exact }
  const byName = roster.find((o) => o.name === raw)
  if (byName) return { ...byName }
  // 直接给出结构化值但花名册尚未收录（例如外部脚本写入的身份）。
  const parts = raw.split(':')
  if (parts[0] === 'owner' && parts[1]) {
    const drill = getDrillCase(parts[1])
    return {
      value: raw,
      name: drill ? String(drill['负责人'] ?? parts[1]) : parts[1],
      role: 'owner',
      drillNo: parts[1],
      label: raw,
    }
  }
  if (parts[0] === 'proxy' && parts[1] && parts[2]) {
    return { value: raw, name: parts[2], role: 'proxy', drillNo: parts[1], label: raw }
  }
  // 纯姓名：默认按 YL-Q061 代核员解析，具体权限仍由按单校验拦截。
  return { value: `proxy:YL-Q061:${raw}`, name: raw, role: 'proxy', drillNo: 'YL-Q061', label: raw }
}

function currentOperator(operator?: Operator | null): Operator | null {
  return operator === undefined ? resolveOperator() : operator
}

// ---------------------------------------------------------------------------
// 原负责人：指定 / 收回代核员
// ---------------------------------------------------------------------------

export function designateProxy(
  drillNo: string,
  proxyNameInput: string,
  operator?: Operator | null,
): WorkflowOutcome {
  const op = currentOperator(operator)
  const name = proxyNameInput.trim()
  const drillRows = listRows(DRILL_MODULE)
  const drill = findDrill(drillRows, drillNo)
  if (!drill) return { ok: false, code: 'NOT_FOUND', message: `没有找到演练原单 ${drillNo}` }
  if (!isOwnerOfDrill(op, drill)) {
    return {
      ok: false,
      code: 'FORBIDDEN_OWNER_ONLY',
      message: `只有演练原单 ${drillNo} 的原负责人「${String(drill['负责人'] ?? '')}」可以指定代核员；当前经办人无权办理。`,
    }
  }
  if (!name) return { ok: false, code: 'VALIDATION', message: '请填写代核员姓名（模拟经办人）。' }
  if (name.length > 20) return { ok: false, code: 'VALIDATION', message: '代核员姓名过长。' }

  const existing = activeGrant(drill)
  if (existing && existing.proxyName === name && existing.status === 'active') {
    return {
      ok: true,
      code: 'OK',
      message: `代核员「${name}」已是演练原单 ${drillNo} 的有效代核员，授权无需重复指定。`,
      data: { grantId: existing.grantId },
    }
  }
  if (existing && existing.status === 'active') {
    return {
      ok: false,
      code: 'GRANT_ACTIVE_EXISTS',
      message: `演练原单 ${drillNo} 已有有效代核员「${existing.proxyName}」；请先收回其代核资格，再指定接替代核员「${name}」。`,
    }
  }

  const grants = [...(drill.proxyGrants ?? [])]
  const grant: ProxyGrant = {
    grantId: `GRANT-${drillNo}-${grants.length + 1}`,
    drillNo,
    proxyId: `proxy:${drillNo}:${name}`,
    proxyName: name,
    station: String(drill['站点'] ?? ''),
    grantedBy: op?.name ?? String(drill['负责人'] ?? ''),
    grantedAt: formatNow(),
    status: 'active',
  }
  grants.push(grant)
  const updatedDrill: DrillCaseRow = { ...drill, proxyGrants: grants }
  persistDrill(updatedDrill)

  // 同步交接单待确认清单上的等待说明（若此前因收回/无授权挂起）。
  const turnover = findLinkedTurnover(listRows(TURNOVER_MODULE), drillNo)
  if (turnover && turnover.receipt) {
    return {
      ok: true,
      code: 'OK',
      message: `已在演练原单 ${drillNo} 指定代核员「${name}」。该单交接回执已生成，新授权仅作记录。`,
      data: { grantId: grant.grantId },
    }
  }
  if (turnover && turnover.waitingReason) {
    const checklist = (turnover.checklist ?? []).map((item) =>
      item.kind === 'signin-check' && item.state === 'blocked-revoked'
        ? { ...item, state: 'waiting-replacement' as const, note: `已正式指定接替代核员「${name}」，等待其提交签到核对。` }
        : item,
    )
    persistTurnover({ ...turnover, checklist, waitingReason: '' })
  }

  return {
    ok: true,
    code: 'OK',
    message: `原负责人「${op?.name ?? ''}」已在演练原单 ${drillNo} 指定代核员「${name}」；该代核员仅可提交本单的签到核对，不能办理其他原单。`,
    data: { grantId: grant.grantId },
  }
}

export function revokeProxy(
  drillNo: string,
  operator?: Operator | null,
  revokeNote?: string,
): WorkflowOutcome {
  const op = currentOperator(operator)
  const drill = getDrillCase(drillNo)
  if (!drill) return { ok: false, code: 'NOT_FOUND', message: `没有找到演练原单 ${drillNo}` }
  if (!isOwnerOfDrill(op, drill)) {
    return {
      ok: false,
      code: 'FORBIDDEN_OWNER_ONLY',
      message: `只有演练原单 ${drillNo} 的原负责人「${String(drill['负责人'] ?? '')}」可以收回代核资格。`,
    }
  }
  const grant = activeGrant(drill)
  if (!grant) {
    return { ok: false, code: 'GRANT_NOT_FOUND', message: `演练原单 ${drillNo} 当前没有有效的代核授权可收回。` }
  }
  const revokedAt = formatNow()
  const grants = (drill.proxyGrants ?? []).map((g) =>
    g.grantId === grant.grantId
      ? { ...g, status: 'revoked' as const, revokedBy: op?.name ?? '', revokedAt, revokeNote: revokeNote ?? '原负责人收回代核资格' }
      : g,
  )
  persistDrill({ ...drill, proxyGrants: grants })

  // 已经提交的签注原样保留；把交接清单对应项标成「授权已收回、需补核」。
  const turnover = findLinkedTurnover(listRows(TURNOVER_MODULE), drillNo)
  if (turnover && !turnover.receipt) {
    const checklist = (turnover.checklist ?? []).map((item) => {
      if (item.kind !== 'signin-check') return item
      const endorsement = (drill.endorsements ?? []).find((e) => e.endorsementId === item.endorsementId)
      const underRevokedGrant = !endorsement || endorsement.grantId === grant.grantId
      if (underRevokedGrant && item.state !== 'adopted') {
        return {
          ...item,
          state: 'blocked-revoked' as const,
          note: `代核员「${grant.proxyName}」资格已于 ${revokedAt} 收回；其收回前正式提交的签注保留为原签注，需接替代核补核。`,
        }
      }
      return item
    })
    persistTurnover({ ...turnover, checklist })
  }

  return {
    ok: true,
    code: 'OK',
    message: `已收回代核员「${grant.proxyName}」在演练原单 ${drillNo} 的代核资格（${revokedAt}）。其此前提交的签到签注已保留，不能再次提交或改动。`,
    data: { grantId: grant.grantId, revokedAt },
  }
}

// ---------------------------------------------------------------------------
// 代核员：提交本单签到核对（唯一写入口）
// ---------------------------------------------------------------------------

export function submitSignin(
  drillNo: string,
  input: SigninInput,
  operator?: Operator | null,
): WorkflowOutcome {
  const op = currentOperator(operator)
  const drill = getDrillCase(drillNo)
  if (!drill) return { ok: false, code: 'NOT_FOUND', message: `没有找到演练原单 ${drillNo}` }

  // 权限按单绑定：代核员只能核对自己被指定的这一场演练。
  const active = isActiveProxyOfDrill(op, drill)
  if (!active) {
    if (op?.role === 'owner') {
      return { ok: false, code: 'FORBIDDEN_NOT_PROXY', message: '签到核对由被指定的代核员提交，原负责人负责指定授权与最终交接确认。' }
    }
    if (op?.role === 'proxy' && op.drillNo !== drillNo) {
      return {
        ok: false,
        code: 'FORBIDDEN_PROXY_SCOPE',
        message: `代核员「${op.name}」只被授权核对演练原单 ${op.drillNo}，不能办理其他原单（${drillNo}）。`,
      }
    }
    const prior = (drill.proxyGrants ?? []).some((g) => g.proxyName === op?.name && g.status === 'revoked')
    if (prior) {
      return {
        ok: false,
        code: 'FORBIDDEN_NOT_PROXY',
        message: `代核员「${op?.name ?? ''}」在 ${drillNo} 的代核资格已收回，不能再次提交或改动签到；已正式提交的签注继续保留。`,
      }
    }
    return {
      ok: false,
      code: 'FORBIDDEN_NOT_PROXY',
      message: `当前经办人「${op?.name ?? '未知'}」不是演练原单 ${drillNo} 的有效指定代核员，不能提交签到核对。`,
    }
  }

  const basis = input.signInBasis.trim()
  if (!basis) return { ok: false, code: 'VALIDATION', message: '请填写签到依据（签到表/点位核对事实）。' }
  const signInTime = input.signInTime.trim() || formatNow()
  const conclusion = input.checkConclusion.trim() || '签到齐全，核对通过。'

  // 一份有效授权对应一份正式签注：已提交过就不能重复提交或改动。
  const endorsements = [...(drill.endorsements ?? [])]
  if (endorsements.some((e) => e.grantId === active.grantId)) {
    return {
      ok: false,
      code: 'DUPLICATE_ENDORSEMENT',
      message: `代核员「${active.proxyName}」已依据该授权正式提交签到签注，不能重复提交或改动；原签注继续有效留档。`,
    }
  }

  const sequence = endorsements.length + 1
  const endorsement: SignEndorsement = {
    endorsementId: `SIGN-${drillNo}-${String(sequence).padStart(2, '0')}`,
    drillNo,
    proxyId: active.proxyId,
    proxyName: active.proxyName,
    grantId: active.grantId,
    submittedAt: formatNow(),
    signInTime,
    signInPlace: input.signInPlace.trim(),
    signInBasis: basis,
    checkConclusion: conclusion,
    sequence,
    kind: sequence === 1 ? 'initial' : 'replacement',
    grantActiveAtSubmission: true,
  }
  endorsements.push(endorsement)
  persistDrill({ ...drill, endorsements })

  // 签到核对结果落到关联交接单的待确认清单。
  const turnover = findLinkedTurnover(listRows(TURNOVER_MODULE), drillNo)
  if (turnover) {
    if (turnover.receipt) {
      return {
        ok: true,
        code: 'OK',
        message: `签到签注 ${endorsement.endorsementId} 已留档；交接单 ${turnoverNo(turnover)} 已生成回执，清单不再变更。`,
        data: { endorsementId: endorsement.endorsementId },
      }
    }
    const items = [...(turnover.checklist ?? [])]
    const itemId = `CHK-${drillNo}-SIGN`
    const nextItem = {
      itemId,
      kind: 'signin-check' as const,
      drillNo,
      endorsementId: endorsement.endorsementId,
      endorser: endorsement.proxyName,
      submittedAt: endorsement.submittedAt,
      conclusion: endorsement.checkConclusion,
      basis: endorsement.signInBasis,
      state: 'ready' as const,
      note: endorsement.kind === 'replacement'
        ? `接替代核员「${endorsement.proxyName}」补核提交；与原签注 ${endorsements[0]?.endorsementId ?? ''} 一并留档，等待原负责人确认。`
        : `${endorsement.proxyName}在授权有效时正式提交；等待原负责人确认交接。`,
    }
    const idx = items.findIndex((i) => i.itemId === itemId || (i.kind === 'signin-check' && i.drillNo === drillNo))
    if (idx >= 0) items[idx] = nextItem
    else items.push(nextItem)
    persistTurnover({ ...turnover, checklist: items, waitingReason: '' })

    return {
      ok: true,
      code: 'OK',
      message: `签到核对已正式提交（签注人：${endorsement.proxyName}，签注号 ${endorsement.endorsementId}），核对结果已列入交接单 ${turnoverNo(turnover)} 的待确认清单。`,
      data: { endorsementId: endorsement.endorsementId, turnoverNo: turnoverNo(turnover) },
    }
  }

  return {
    ok: true,
    code: 'OK',
    message: `签到核对已提交（签注人：${endorsement.proxyName}）；但未找到 ${drillNo} 关联的班组交接单。`,
    data: { endorsementId: endorsement.endorsementId },
  }
}

function turnoverNo(t: TurnoverCaseRow): string {
  return String(t['登记编号'] ?? '')
}

// ---------------------------------------------------------------------------
// 原负责人：在交接原单上实际点击确认（唯一确认入口，幂等）
// ---------------------------------------------------------------------------

export function confirmTurnover(
  turnoverNoInput: string,
  operator?: Operator | null,
): WorkflowOutcome {
  const op = currentOperator(operator)
  const turnover = getTurnoverCase(turnoverNoInput)
  if (!turnover) return { ok: false, code: 'NOT_FOUND', message: `没有找到交接单 ${turnoverNoInput}` }
  const drillNo = turnoverDrillNo(turnover)
  const drill = getDrillCase(drillNo)

  if (!isOwnerOfTurnover(op, turnover, drill)) {
    return {
      ok: false,
      code: 'FORBIDDEN_OWNER_ONLY',
      message: `班组交接的确认权限归原负责人「${String(turnover['负责人'] ?? drill?.['负责人'] ?? '')}」；代核员只能查看待办的签到依据和实际交接结果，不能确认交接或改动交接回执。`,
    }
  }

  // 幂等：同一张交接原单的确认只生效一次，再次操作保留已办回执。
  if (turnover.receipt) {
    return {
      ok: true,
      code: 'REUSED_RECEIPT',
      message: `交接单 ${turnoverNo(turnover)} 已确认，原回执 ${turnover.receipt.receiptNo} 完整保留：采用演练原号 ${turnover.receipt.drillNo}、签注人 ${turnover.receipt.endorser}、实际确认人 ${turnover.receipt.confirmer}。本次重复操作未生成新回执。`,
      data: { receipt: turnover.receipt, reused: true },
    }
  }

  const decision = evaluateConfirm(turnover, drill)
  if (!decision.adoptable || !decision.endorsement) {
    // 闸门未过：交接保持待确认，落等待原因与清单状态。
    const items = (turnover.checklist ?? []).map((item) => {
      if (item.kind !== 'signin-check') return item
      if (decision.code === 'NO_SIGNIN') return { ...item, state: 'missing' as const, note: decision.reason }
      const endorsement = drill ? endorsementsOf(drill).find((e) => e.endorsementId === item.endorsementId) : undefined
      const grant = endorsement && drill ? (drill.proxyGrants ?? []).find((g) => g.grantId === endorsement.grantId) : undefined
      if (grant?.status === 'revoked') {
        return { ...item, state: 'blocked-revoked' as const, note: decision.reason }
      }
      return { ...item, state: 'waiting-replacement' as const, note: decision.reason }
    })
    persistTurnover({ ...turnover, checklist: items, waitingReason: decision.reason, status: '待确认', pending: true })
    return {
      ok: false,
      code: decision.code,
      message: decision.reason,
      data: { turnoverNo: turnoverNo(turnover), drillNo },
    }
  }

  const adopted = decision.endorsement
  const confirmedAt = formatNow()
  const confirmer = op?.name ?? String(turnover['负责人'] ?? '')
  const receipt: TurnoverCaseRow['receipt'] = {
    receiptNo: `RC-${turnoverNo(turnover)}`,
    turnoverNo: turnoverNo(turnover),
    drillNo,
    confirmedAt,
    confirmer,
    endorser: adopted.proxyName,
    endorsementId: adopted.endorsementId,
    endorsementSubmittedAt: adopted.submittedAt,
    endorsementKind: adopted.kind,
  }

  const checklist = (turnover.checklist ?? []).map((item) =>
    item.kind === 'signin-check' && item.endorsementId === adopted.endorsementId
      ? {
          ...item,
          state: 'adopted' as const,
          note: `已采用签注 ${adopted.endorsementId}（签注人 ${adopted.proxyName}），随交接回执 ${receipt.receiptNo} 归档。`,
        }
      : item,
  )
  // 若被采用项不在清单里（外部档），补一条已采用清单。
  if (!checklist.some((i) => i.kind === 'signin-check' && i.endorsementId === adopted.endorsementId)) {
    checklist.push({
      itemId: `CHK-${drillNo}-SIGN`,
      kind: 'signin-check',
      drillNo,
      endorsementId: adopted.endorsementId,
      endorser: adopted.proxyName,
      submittedAt: adopted.submittedAt,
      conclusion: adopted.checkConclusion,
      basis: adopted.signInBasis,
      state: 'adopted',
      note: `已采用签注 ${adopted.endorsementId}。`,
    })
  }

  persistTurnover({
    ...turnover,
    status: '已确认',
    pending: false,
    abnormal: false,
    checklist,
    waitingReason: '',
    receipt,
  })

  // 回填演练原单：签注采用痕迹 + 原单上的真实采用结论。
  if (drill) {
    const endorsements = (drill.endorsements ?? []).map((e) =>
      e.endorsementId === adopted.endorsementId
        ? { ...e, adoptedReceiptNo: receipt.receiptNo, adoptedAt: confirmedAt, adoptedBy: confirmer }
        : e,
    )
    persistDrill({
      ...drill,
      endorsements,
      lastAdoption: {
        endorsementId: adopted.endorsementId,
        endorser: adopted.proxyName,
        confirmedBy: confirmer,
        confirmedAt,
        receiptNo: receipt.receiptNo,
      },
    })
  }

  return {
    ok: true,
    code: 'OK',
    message: `交接单 ${receipt.turnoverNo} 已由原负责人「${confirmer}」实际确认并生成回执 ${receipt.receiptNo}：`
      + `采用演练原号 ${drillNo} 的签到核对，实际采用签注人「${adopted.proxyName}」（${adopted.endorsementId}）。`,
    data: { receipt },
  }
}

// ---------------------------------------------------------------------------
// 落盘（只写对应模块分片）
// ---------------------------------------------------------------------------

function persistDrill(row: DrillCaseRow): void {
  const rows = listRows(DRILL_MODULE)
  const idx = rows.findIndex((r) => String((r as DrillCaseRow)['登记编号']) === String(row['登记编号']))
  const next: EntryRow[] = [...rows]
  if (idx >= 0) next[idx] = row as EntryRow
  else next.push(row as EntryRow)
  saveRows(DRILL_MODULE, next)
}

function persistTurnover(row: TurnoverCaseRow): void {
  const rows = listRows(TURNOVER_MODULE)
  const no = String(row['登记编号'])
  const idx = rows.findIndex((r) => String((r as TurnoverCaseRow)['登记编号']) === no)
  const next: EntryRow[] = [...rows]
  if (idx >= 0) next[idx] = row as EntryRow
  else next.push(row as EntryRow)
  saveRows(TURNOVER_MODULE, next)
}
