import { describe, it, expect, beforeEach } from 'vitest'
import {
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
import { resetRows } from '@/data/local-store'
import { DRILL_MODULE, TURNOVER_MODULE, median } from '@/domain/drill-proxy'

// 应急演练签到代核权限：Q061/JJ-Q071 收回-补核链路、五份性能档、Q062 独立性、幂等与越权拦截。
describe('应急演练签到代核', () => {
  beforeEach(() => {
    resetRows(DRILL_MODULE)
    resetRows(TURNOVER_MODULE)
  })

  it('种子包含 Q061 周已签注、JJ-Q071 待确认，以及五份独立有效档', () => {
    const q061 = getDrillCase('YL-Q061')
    const q071 = getTurnoverCase('JJ-Q071')
    expect(q061).toBeDefined()
    expect(q061?.proxyGrants?.[0]?.proxyName).toBe('周')
    expect(q061?.endorsements?.length).toBe(1)
    expect(q061?.endorsements?.[0]?.proxyName).toBe('周')
    expect(q071?.status).toBe('待确认')
    expect(q071?.receipt).toBeFalsy()
    expect(q071?.checklist?.[0]?.state).toBe('ready')

    for (let i = 1; i <= 5; i += 1) {
      const no = `YL-Q10${i}`
      const jj = `JJ-Q10${i}`
      const drill = getDrillCase(no)
      const turnover = getTurnoverCase(jj)
      expect(drill?.endorsements?.length).toBe(1)
      expect(turnover?.status).toBe('待确认')
      expect(turnover?.receipt).toBeFalsy()
      expect(turnover?.drillNo).toBe(no)
    }
    expect(listDrillCases().length).toBeGreaterThanOrEqual(7)
    expect(listTurnoverCases().length).toBeGreaterThanOrEqual(7)
  })

  it('Q061：收回周资格后，周不能再提交/改动，交接仍待确认并给出补核原因', () => {
    const owner = resolveOperator('owner:YL-Q061')!
    const zhou = resolveOperator('proxy:YL-Q061:周')!

    const revoke = revokeProxy('YL-Q061', owner)
    expect(revoke.ok).toBe(true)
    expect(getDrillCase('YL-Q061')?.proxyGrants?.[0]?.status).toBe('revoked')

    // 周的原签注原样保留。
    const q061AfterRevoke = getDrillCase('YL-Q061')!
    expect(q061AfterRevoke.endorsements?.length).toBe(1)
    expect(q061AfterRevoke.endorsements?.[0]?.endorsementId).toBe('SIGN-YL-Q061-01')

    // 收回后周再次提交被拒。
    const resubmit = submitSignin(
      'YL-Q061',
      { signInTime: '', signInPlace: '', signInBasis: '试图补提交', checkConclusion: '' },
      zhou,
    )
    expect(resubmit.ok).toBe(false)
    expect(resubmit.code).toBe('FORBIDDEN_NOT_PROXY')
    expect(getDrillCase('YL-Q061')?.endorsements?.length).toBe(1)

    // 周在交接单没有确认权限。
    const zhouConfirm = confirmTurnover('JJ-Q071', zhou)
    expect(zhouConfirm.ok).toBe(false)
    expect(zhouConfirm.code).toBe('FORBIDDEN_OWNER_ONLY')

    // 原负责人第一次确认：收回前签注不被采用，交接保持待确认 + 等待原因。
    const firstConfirm = confirmTurnover('JJ-Q071', owner)
    expect(firstConfirm.ok).toBe(false)
    expect(firstConfirm.code).toBe('NEED_REPLACEMENT')
    const q071 = getTurnoverCase('JJ-Q071')!
    expect(q071.status).toBe('待确认')
    expect(q071.receipt).toBeFalsy()
    expect(q071.waitingReason).toContain('周')
    expect(q071.waitingReason).toContain('接替代核员')
    expect(q071.checklist?.[0]?.state).toBe('blocked-revoked')
  })

  it('Q061：正式指定陆 → 陆补核提交 → 原负责人确认采用陆；重开能分清原签注与实际采用签注；重复确认保留回执', () => {
    const owner = resolveOperator('owner:YL-Q061')!
    const lu = resolveOperator('proxy:YL-Q061:陆')!

    expect(revokeProxy('YL-Q061', owner).ok).toBe(true)

    // 未正式指定前，陆不能提交。
    const earlyLu = submitSignin(
      'YL-Q061',
      { signInTime: '2026-12-09 10:00:00', signInPlace: '北站', signInBasis: '陆补核签到依据', checkConclusion: '' },
      lu,
    )
    expect(earlyLu.ok).toBe(false)

    const designate = designateProxy('YL-Q061', '陆', owner)
    expect(designate.ok).toBe(true)
    const q061AfterGrant = getDrillCase('YL-Q061')!
    expect(q061AfterGrant.proxyGrants?.some((g) => g.proxyName === '陆' && g.status === 'active')).toBe(true)

    const luSign = submitSignin(
      'YL-Q061',
      {
        signInTime: '2026-12-09 10:05:00',
        signInPlace: '北站站控室',
        signInBasis: '接替代核员陆按补核要求重新核对北站签到与点位，到场 12 人。',
        checkConclusion: '补核签到齐全，核对通过。',
      },
      lu,
    )
    expect(luSign.ok).toBe(true)
    const q061AfterSign = getDrillCase('YL-Q061')!
    expect(q061AfterSign.endorsements?.length).toBe(2)
    const zhouEndorsement = q061AfterSign.endorsements?.find((e) => e.proxyName === '周')
    const luEndorsement = q061AfterSign.endorsements?.find((e) => e.proxyName === '陆')
    expect(zhouEndorsement?.kind).toBe('initial')
    expect(luEndorsement?.kind).toBe('replacement')
    expect(luEndorsement?.endorsementId).toBe('SIGN-YL-Q061-02')

    // 清单项已切换为陆的签注并等待确认。
    const q071Before = getTurnoverCase('JJ-Q071')!
    expect(q071Before.checklist?.[0]?.endorsementId).toBe('SIGN-YL-Q061-02')
    expect(q071Before.checklist?.[0]?.state).toBe('ready')

    const confirm = confirmTurnover('JJ-Q071', owner)
    expect(confirm.ok).toBe(true)
    expect(confirm.code).toBe('OK')
    const q071 = getTurnoverCase('JJ-Q071')!
    expect(q071.status).toBe('已确认')
    expect(q071.receipt).toMatchObject({
      receiptNo: 'RC-JJ-Q071',
      turnoverNo: 'JJ-Q071',
      drillNo: 'YL-Q061',
      endorser: '陆',
      endorsementId: 'SIGN-YL-Q061-02',
      confirmer: '林岸',
      endorsementKind: 'replacement',
    })

    // 原单上：周的原签注未被采用，陆的签注被采用并回填确认人。
    const q061 = getDrillCase('YL-Q061')!
    expect(q061.lastAdoption).toMatchObject({ endorser: '陆', endorsementId: 'SIGN-YL-Q061-02', confirmedBy: '林岸' })
    expect(q061.endorsements?.find((e) => e.proxyName === '周')?.adoptedReceiptNo).toBeUndefined()
    expect(q061.endorsements?.find((e) => e.proxyName === '陆')?.adoptedReceiptNo).toBe('RC-JJ-Q071')
    expect(q061.endorsements?.find((e) => e.proxyName === '陆')?.adoptedBy).toBe('林岸')

    // 再次确认只返回原回执，不产生第二份。
    const again = confirmTurnover('JJ-Q071', owner)
    expect(again.ok).toBe(true)
    expect(again.code).toBe('REUSED_RECEIPT')
    expect((again.data?.receipt as { receiptNo: string }).receiptNo).toBe('RC-JJ-Q071')
    expect(getTurnoverCase('JJ-Q071')?.receipt?.receiptNo).toBe('RC-JJ-Q071')
  })

  it('五份独立有效档由各自原负责人逐次确认，签注人与确认人正确，且互不影响', () => {
    const expectedOwners = ['魏桥', '柳青', '方岳', '江晚', '韩石']
    const expectedProxies = ['吴启', '郑和', '王序', '冯安', '褚实']
    for (let i = 1; i <= 5; i += 1) {
      const no = `YL-Q10${i}`
      const jj = `JJ-Q10${i}`
      const owner = resolveOperator(`owner:${no}`)!
      const result = confirmTurnover(jj, owner)
      expect(result.ok).toBe(true)
      const receipt = getTurnoverCase(jj)?.receipt
      expect(receipt).toMatchObject({ drillNo: no, endorser: expectedProxies[i - 1], confirmer: expectedOwners[i - 1] })
      const drill = getDrillCase(no)
      expect(drill?.lastAdoption?.endorser).toBe(expectedProxies[i - 1])
      expect(drill?.lastAdoption?.confirmedBy).toBe(expectedOwners[i - 1])
      // 幂等。
      expect(confirmTurnover(jj, owner).code).toBe('REUSED_RECEIPT')
    }
    // 五份回执彼此独立。
    const receipts = listTurnoverCases().map((t) => t.receipt?.receiptNo).filter(Boolean)
    expect(new Set(receipts).size).toBe(receipts.length)
  })

  it('南站 YL-Q062/JJ-Q062 按各自授权签到办理；周不能跨单办理，苏晓不能确认交接', () => {
    const southOwner = resolveOperator('owner:YL-Q062')!
    const su = resolveOperator('proxy:YL-Q062:苏晓')!
    const zhou = resolveOperator('proxy:YL-Q061:周')!

    // 周试图在南站单提交签到 → 越权（只能核对 YL-Q061）。
    const cross = submitSignin(
      'YL-Q062',
      { signInTime: '', signInPlace: '', signInBasis: '跨单', checkConclusion: '' },
      zhou,
    )
    expect(cross.ok).toBe(false)
    expect(cross.code).toBe('FORBIDDEN_PROXY_SCOPE')

    // 苏晓（代核员）在交接单没有确认权。
    expect(confirmTurnover('JJ-Q062', su).code).toBe('FORBIDDEN_OWNER_ONLY')

    // 南站原负责人直接确认采用苏晓的有效签注。
    const result = confirmTurnover('JJ-Q062', southOwner)
    expect(result.ok).toBe(true)
    expect(getTurnoverCase('JJ-Q062')?.receipt).toMatchObject({
      drillNo: 'YL-Q062',
      endorser: '苏晓',
      confirmer: '沈渡',
      endorsementId: 'SIGN-YL-Q062-01',
    })
    // 北站仍待确认（本测试未走补核链路时）。
    expect(getTurnoverCase('JJ-Q071')?.receipt).toBeFalsy()
  })

  it('没有任何签到签注的交接不能确认，返回 NO_SIGNIN', async () => {
    // 直接构造一份无签注演练 + 关联交接。
    const drills = listDrillCases()
    const turnovers = listTurnoverCases()
    const bareDrill = {
      ...drills[0],
      id: 9001,
      登记编号: 'YL-EMPTY',
      负责人: '空缺负责人',
      proxyGrants: [],
      endorsements: [],
      lastAdoption: null,
    }
    const bareTurnover = {
      ...turnovers[0],
      id: 9001,
      登记编号: 'JJ-EMPTY',
      drillNo: 'YL-EMPTY',
      负责人: '空缺负责人',
      checklist: [],
      waitingReason: '',
      receipt: null,
      status: '待确认',
      pending: true,
    }
    // 通过服务落盘路径写入（node 下为内存缓存）。
    const { saveRows } = await import('@/data/local-store')
    saveRows(DRILL_MODULE, [...drills, bareDrill])
    saveRows(TURNOVER_MODULE, [...turnovers, bareTurnover])

    const owner = resolveOperator('owner:YL-EMPTY')!
    const result = confirmTurnover('JJ-EMPTY', owner)
    expect(result.ok).toBe(false)
    expect(result.code).toBe('NO_SIGNIN')
    expect(getTurnoverCase('JJ-EMPTY')?.status).toBe('待确认')
  })

  it('median 工具对五个读数取中间值', () => {
    expect(median([12, 9, 30, 4, 21])).toBe(12)
    expect(median([1, 2, 3, 4])).toBe(2.5)
  })
})
