import type { EntryRow } from './types'
import type { DrillCaseRow, TurnoverCaseRow } from '@/domain/drill-proxy'

/**
 * 应急演练签到代核验收合成档（全部为本机数据、模拟经办人）。
 *
 * 初始状态严格对应任务开场：
 * - 北站 YL-Q061：原负责人林岸已指定代核员周，周已在授权有效时正式提交签到签注；
 *   交接单 JJ-Q071 仍待确认（收回周资格、补陆等动作由验收流程在界面/服务上完成）。
 * - 南站 YL-Q062 / JJ-Q062：各自独立的授权与签到，走直接采用的正常链路。
 * - YL-Q101..Q105 + JJ-Q101..Q105：五份独立的「有效签到 + 待确认交接」档，
 *   供五读数性能试验逐次实际确认。
 */

function drillRow(
  id: number,
  no: string,
  station: string,
  theme: string,
  team: string,
  owner: string,
  note: string,
  extra: Partial<DrillCaseRow>,
): DrillCaseRow {
  return {
    id,
    status: '待确认',
    pending: true,
    abnormal: false,
    演练主题: theme,
    参与班组: team,
    演练日期: '2026-12-09',
    登记编号: no,
    负责人: owner,
    生效版本: 'DP-2026.12',
    附注: note,
    站点: station,
    ...extra,
  }
}

function turnoverRow(
  id: number,
  no: string,
  drillNo: string,
  station: string,
  handoverFrom: string,
  handoverTo: string,
  location: string,
  owner: string,
  note: string,
  extra: Partial<TurnoverCaseRow>,
): TurnoverCaseRow {
  return {
    id,
    status: '待确认',
    pending: true,
    abnormal: false,
    交班人员: handoverFrom,
    接班人员: handoverTo,
    交接地点: location,
    登记编号: no,
    负责人: owner,
    生效版本: 'HJ-2026.12',
    附注: note,
    drillNo,
    站点: station,
    ...extra,
  }
}

const q061Basis = '北站签到表核对：参演 12 人于 08:25–08:31 全部签到；北门调压箱、K12+300 阀室两个点位签到记录与现场人员一致。'
const q061Conclusion = '签到齐全、人证相符，签到核对通过。'

export const SCENARIO_DRILL_ROWS: DrillCaseRow[] = [
  drillRow(
    101,
    'YL-Q061',
    '北站',
    '北站燃气管线泄漏应急演练（签到代核）',
    '北站巡检一班',
    '林岸',
    '北站原单；原负责人林岸已指定代核员周，周已正式提交签到签注，交接单 JJ-Q071 待确认。',
    {
      proxyGrants: [
        {
          grantId: 'GRANT-YL-Q061-1',
          drillNo: 'YL-Q061',
          proxyId: 'proxy:YL-Q061:周',
          proxyName: '周',
          station: '北站',
          grantedBy: '林岸',
          grantedAt: '2026-12-09 07:40:00',
          status: 'active',
        },
      ],
      endorsements: [
        {
          endorsementId: 'SIGN-YL-Q061-01',
          drillNo: 'YL-Q061',
          proxyId: 'proxy:YL-Q061:周',
          proxyName: '周',
          grantId: 'GRANT-YL-Q061-1',
          submittedAt: '2026-12-09 08:36:00',
          signInTime: '2026-12-09 08:31:00',
          signInPlace: '北站站控室签到点 / 北门调压箱',
          signInBasis: q061Basis,
          checkConclusion: q061Conclusion,
          sequence: 1,
          kind: 'initial',
          grantActiveAtSubmission: true,
        },
      ],
      lastAdoption: null,
    },
  ),
  drillRow(
    102,
    'YL-Q062',
    '南站',
    '南站阀室火灾与停气切换应急演练',
    '南站巡检三班',
    '沈渡',
    '南站原单；代核员苏晓已按本单授权提交签到，交接单 JJ-Q062 待确认，与北站流程相互独立。',
    {
      proxyGrants: [
        {
          grantId: 'GRANT-YL-Q062-1',
          drillNo: 'YL-Q062',
          proxyId: 'proxy:YL-Q062:苏晓',
          proxyName: '苏晓',
          station: '南站',
          grantedBy: '沈渡',
          grantedAt: '2026-12-09 07:45:00',
          status: 'active',
        },
      ],
      endorsements: [
        {
          endorsementId: 'SIGN-YL-Q062-01',
          drillNo: 'YL-Q062',
          proxyId: 'proxy:YL-Q062:苏晓',
          proxyName: '苏晓',
          grantId: 'GRANT-YL-Q062-1',
          submittedAt: '2026-12-09 08:42:00',
          signInTime: '2026-12-09 08:38:00',
          signInPlace: '南站阀室集合点',
          signInBasis: '南站签到表核对：参演 9 人全部签到；阀室、调压站两个点位签到与工器具清点一致。',
          checkConclusion: '签到齐全，代核通过。',
          sequence: 1,
          kind: 'initial',
          grantActiveAtSubmission: true,
        },
      ],
      lastAdoption: null,
    },
  ),
  ...[
    { no: 'YL-Q101', jj: 'JJ-Q101', station: '临江站', theme: '临江站管线泄漏应急演练', team: '临江巡检班', owner: '魏桥', proxy: '吴启', id: 111, tid: 211 },
    { no: 'YL-Q102', jj: 'JJ-Q102', station: '望岳站', theme: '望岳站阀室超压应急演练', team: '望岳巡检班', owner: '柳青', proxy: '郑和', id: 112, tid: 212 },
    { no: 'YL-Q103', jj: 'JJ-Q103', station: '栖霞站', theme: '栖霞站阴极保护异常应急演练', team: '栖霞巡检班', owner: '方岳', proxy: '王序', id: 113, tid: 213 },
    { no: 'YL-Q104', jj: 'JJ-Q104', station: '听涛站', theme: '听涛站穿越段抢险应急演练', team: '听涛巡检班', owner: '江晚', proxy: '冯安', id: 114, tid: 214 },
    { no: 'YL-Q105', jj: 'JJ-Q105', station: '归雁站', theme: '归雁站冬季保供应急演练', team: '归雁巡检班', owner: '韩石', proxy: '褚实', id: 115, tid: 215 },
  ].map((cfg, idx) =>
    drillRow(
      cfg.id,
      cfg.no,
      cfg.station,
      cfg.theme,
      cfg.team,
      cfg.owner,
      `性能试验独立档 ${idx + 1}/5：${cfg.station}演练，代核员${cfg.proxy}已提交有效签到，交接单${cfg.jj}待原负责人${cfg.owner}确认。`,
      {
        proxyGrants: [
          {
            grantId: `GRANT-${cfg.no}-1`,
            drillNo: cfg.no,
            proxyId: `proxy:${cfg.no}:${cfg.proxy}`,
            proxyName: cfg.proxy,
            station: cfg.station,
            grantedBy: cfg.owner,
            grantedAt: `2026-12-09 07:${40 + idx}:00`,
            status: 'active',
          },
        ],
        endorsements: [
          {
            endorsementId: `SIGN-${cfg.no}-01`,
            drillNo: cfg.no,
            proxyId: `proxy:${cfg.no}:${cfg.proxy}`,
            proxyName: cfg.proxy,
            grantId: `GRANT-${cfg.no}-1`,
            submittedAt: `2026-12-09 08:${30 + idx * 2}:00`,
            signInTime: `2026-12-09 08:${25 + idx * 2}:00`,
            signInPlace: `${cfg.station}集合点`,
            signInBasis: `${cfg.station}签到表核对：参演人员全部到场，各点位签到与现场核对一致（独立合成档 ${idx + 1}）。`,
            checkConclusion: '签到齐全，核对通过。',
            sequence: 1,
            kind: 'initial',
            grantActiveAtSubmission: true,
          },
        ],
        lastAdoption: null,
      },
    ),
  ),
]

export const SCENARIO_TURNOVER_ROWS: TurnoverCaseRow[] = [
  turnoverRow(
    201,
    'JJ-Q071',
    'YL-Q061',
    '北站',
    '北站巡检一班（交班：赵岭）',
    '北站巡检二班（接班：孙禾）',
    '北站站控室',
    '林岸',
    '关联演练原单 YL-Q061；代核签到核对结果进入本单待确认清单；确认权归原负责人林岸。',
    {
      handoverResult: {
        handedAt: '2026-12-09 09:10:00',
        fromTeam: '北站巡检一班',
        toTeam: '北站巡检二班',
        location: '北站站控室',
        equipmentStatus: '北门调压箱、K12+300 阀室运行正常；演练模拟泄漏点已复位，工具与防护器材清点齐全。',
        pendingIssues: 'K12+300 阀室密封圈列入下周复检计划，不影响本次交接。',
        content: '应急演练现场交接完成：演练记录、签到表、代核签注与实际交接结果已在本机登记。',
      },
      checklist: [
        {
          itemId: 'CHK-YL-Q061-SIGN',
          kind: 'signin-check',
          drillNo: 'YL-Q061',
          endorsementId: 'SIGN-YL-Q061-01',
          endorser: '周',
          submittedAt: '2026-12-09 08:36:00',
          conclusion: q061Conclusion,
          basis: q061Basis,
          state: 'ready',
          note: '周在代核授权有效时正式提交；等待原负责人确认交接。',
        },
      ],
      waitingReason: '',
      receipt: null,
    },
  ),
  turnoverRow(
    202,
    'JJ-Q062',
    'YL-Q062',
    '南站',
    '南站巡检三班（交班：高岚）',
    '南站巡检四班（接班：罗启）',
    '南站阀室',
    '沈渡',
    '关联演练原单 YL-Q062；按南站各自的授权与签到办理，不与北站流程混用。',
    {
      handoverResult: {
        handedAt: '2026-12-09 09:15:00',
        fromTeam: '南站巡检三班',
        toTeam: '南站巡检四班',
        location: '南站阀室',
        equipmentStatus: '阀室与调压站设备状态正常；演练用灭火器材已归位。',
        pendingIssues: '无遗留事项。',
        content: '南站应急演练交接完成，签到代核签注由苏晓提交。',
      },
      checklist: [
        {
          itemId: 'CHK-YL-Q062-SIGN',
          kind: 'signin-check',
          drillNo: 'YL-Q062',
          endorsementId: 'SIGN-YL-Q062-01',
          endorser: '苏晓',
          submittedAt: '2026-12-09 08:42:00',
          conclusion: '签到齐全，代核通过。',
          basis: '南站签到表核对：参演 9 人全部签到；阀室、调压站两个点位签到与工器具清点一致。',
          state: 'ready',
          note: '苏晓在授权有效时提交；等待原负责人沈渡确认。',
        },
      ],
      waitingReason: '',
      receipt: null,
    },
  ),
  ...[
    { no: 'YL-Q101', jj: 'JJ-Q101', station: '临江站', owner: '魏桥', proxy: '吴启', tid: 211 },
    { no: 'YL-Q102', jj: 'JJ-Q102', station: '望岳站', owner: '柳青', proxy: '郑和', tid: 212 },
    { no: 'YL-Q103', jj: 'JJ-Q103', station: '栖霞站', owner: '方岳', proxy: '王序', tid: 213 },
    { no: 'YL-Q104', jj: 'JJ-Q104', station: '听涛站', owner: '江晚', proxy: '冯安', tid: 214 },
    { no: 'YL-Q105', jj: 'JJ-Q105', station: '归雁站', owner: '韩石', proxy: '褚实', tid: 215 },
  ].map((cfg, idx) =>
    turnoverRow(
      cfg.tid,
      cfg.jj,
      cfg.no,
      cfg.station,
      `${cfg.station}交班班组（交班人：${cfg.owner}）`,
      `${cfg.station}接班班组（接班人：值班长${idx + 1}）`,
      `${cfg.station}站控室`,
      cfg.owner,
      `性能试验独立交接档 ${idx + 1}/5：与 ${cfg.no} 的有效签到一一对应。`,
      {
        handoverResult: {
          handedAt: `2026-12-09 09:${20 + idx}:00`,
          fromTeam: `${cfg.station}交班班组`,
          toTeam: `${cfg.station}接班班组`,
          location: `${cfg.station}站控室`,
          equipmentStatus: '演练涉及设备已复位，运行参数正常。',
          pendingIssues: '无。',
          content: `${cfg.station}实际交接结果已登记，含签到依据与代核结论。`,
        },
        checklist: [
          {
            itemId: `CHK-${cfg.no}-SIGN`,
            kind: 'signin-check',
            drillNo: cfg.no,
            endorsementId: `SIGN-${cfg.no}-01`,
            endorser: cfg.proxy,
            submittedAt: `2026-12-09 08:${30 + idx * 2}:00`,
            conclusion: '签到齐全，核对通过。',
            basis: `${cfg.station}签到表核对：参演人员全部到场，各点位签到与现场核对一致（独立合成档 ${idx + 1}）。`,
            state: 'ready',
            note: `${cfg.proxy}提交的有效签到，等待原负责人${cfg.owner}确认。`,
          },
        ],
        waitingReason: '',
        receipt: null,
      },
    ),
  ),
]

/** 把验收合成档合并进通用种子（同编号以场景档为准）。 */
export function withScenarioRows(seed: Record<string, EntryRow[]>): Record<string, EntryRow[]> {
  const drillBase = seed.drill ?? []
  const turnoverBase = seed.turnover ?? []
  const drillExisting = new Map(drillBase.map((row) => [String((row as DrillCaseRow)['登记编号']), row]))
  const turnoverExisting = new Map(turnoverBase.map((row) => [String((row as TurnoverCaseRow)['登记编号']), row]))
  for (const row of SCENARIO_DRILL_ROWS) drillExisting.set(String(row['登记编号']), row)
  for (const row of SCENARIO_TURNOVER_ROWS) turnoverExisting.set(String(row['登记编号']), row)
  return {
    ...seed,
    drill: [...drillExisting.values()],
    turnover: [...turnoverExisting.values()],
  }
}
