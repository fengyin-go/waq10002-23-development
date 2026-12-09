<template>
  <section class="page dp-page" data-module="turnover" data-testid="turnover-page">
    <header class="page-head">
      <div>
        <h2>班组交接 · 签到核对确认</h2>
        <p class="page-desc">
          交接待确认清单承接演练签到代核结果；原负责人在交接原单实际点击确认后，回执记录采用的演练原号、签注人与实际确认人。代核员仅可只读查看。
        </p>
      </div>
      <div class="page-actions">
        <button class="btn primary" data-testid="open-create" type="button" @click="openCreate">
          登记班组交接
        </button>
      </div>
    </header>

    <div class="stat-row">
      <article class="stat-card"><span class="stat-label">交接原单</span><strong class="stat-value">{{ cases.length }}</strong></article>
      <article class="stat-card"><span class="stat-label">待确认</span><strong class="stat-value">{{ pendingCount }}</strong></article>
      <article class="stat-card"><span class="stat-label">待补核 / 受阻</span><strong class="stat-value">{{ blockedCount }}</strong></article>
      <article class="stat-card"><span class="stat-label">已办回执</span><strong class="stat-value">{{ confirmedCount }}</strong></article>
    </div>

    <div class="table-scroll">
      <table class="data-table dp-table">
        <thead>
          <tr>
            <th>交接单号</th>
            <th>演练原号</th>
            <th>站点</th>
            <th>交班人员</th>
            <th>接班人员</th>
            <th>原负责人</th>
            <th>待确认清单</th>
            <th>状态 / 回执</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in cases"
            :key="String(row.id)"
            :data-testid="`turnover-row-${row.id}`"
            :data-turnover-no="turnoverNo(row)"
            :data-status="String(row.status)"
            :class="{ 'dp-row-active': selectedNo === turnoverNo(row) }"
          >
            <td class="dp-no-cell">{{ turnoverNo(row) }}</td>
            <td>
              <RouterLink class="dp-link" :to="`/drill?open=${drillNoOf(row)}`">{{ drillNoOf(row) || '—' }}</RouterLink>
            </td>
            <td>{{ row['站点'] ?? '—' }}</td>
            <td>{{ row['交班人员'] ?? '—' }}</td>
            <td>{{ row['接班人员'] ?? '—' }}</td>
            <td>{{ ownerName(row) }}</td>
            <td>
              <span class="dp-badge" :class="checklistBadgeClass(row)">{{ checklistSummary(row) }}</span>
            </td>
            <td>
              {{ row.status }}
              <span v-if="row.receipt" class="dp-badge dp-badge--adopted" :data-testid="`row-receipt-${turnoverNo(row)}`">已出回执</span>
            </td>
            <td class="row-actions">
              <button class="link" type="button" :data-testid="`turnover-open-${turnoverNo(row)}`" @click="openDetail(turnoverNo(row))">
                打开交接原单
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 交接原单详情 -->
    <div v-if="selected" class="modal-backdrop" data-testid="turnover-detail-backdrop" @click.self="closeDetail">
      <div class="modal dp-modal" data-testid="turnover-detail" role="dialog" aria-label="班组交接原单详情">
        <div class="dp-modal__head">
          <div>
            <h3>班组交接原单 {{ turnoverNo(selected) }}</h3>
            <p class="dp-sub">关联演练原号 {{ drillNoOf(selected) || '—' }} ｜ {{ selected['站点'] ?? '' }}</p>
          </div>
          <button class="btn ghost" type="button" data-testid="turnover-detail-close" @click="closeDetail">关闭</button>
        </div>

        <div v-if="feedback" class="dp-feedback" :class="`dp-feedback--${feedback.kind}`" data-testid="turnover-feedback" role="status">
          {{ feedback.text }}
        </div>

        <!-- 交接原单字段 -->
        <section class="dp-section" data-testid="turnover-fields">
          <h4>交接原单信息</h4>
          <dl class="dp-kv">
            <div v-for="field in meta.fields" :key="field" class="dp-kv__row">
              <dt>{{ field }}</dt>
              <dd>{{ displayField(selected, field) }}</dd>
            </div>
          </dl>
        </section>

        <!-- 实际交接结果（代核员可查看） -->
        <section class="dp-section" data-testid="handover-result">
          <h4>实际交接结果</h4>
          <dl class="dp-kv dp-kv--compact">
            <div class="dp-kv__row"><dt>交接时间</dt><dd>{{ selected.handoverResult?.handedAt ?? '—' }}</dd></div>
            <div class="dp-kv__row"><dt>交班班组</dt><dd>{{ selected.handoverResult?.fromTeam ?? selected['交班人员'] ?? '—' }}</dd></div>
            <div class="dp-kv__row"><dt>接班班组</dt><dd>{{ selected.handoverResult?.toTeam ?? selected['接班人员'] ?? '—' }}</dd></div>
            <div class="dp-kv__row"><dt>交接地点</dt><dd>{{ selected.handoverResult?.location ?? selected['交接地点'] ?? '—' }}</dd></div>
            <div class="dp-kv__row dp-kv__row--wide"><dt>设备/现场状态</dt><dd>{{ selected.handoverResult?.equipmentStatus ?? '—' }}</dd></div>
            <div class="dp-kv__row dp-kv__row--wide"><dt>遗留事项</dt><dd>{{ selected.handoverResult?.pendingIssues ?? '—' }}</dd></div>
            <div class="dp-kv__row dp-kv__row--wide"><dt>交接内容</dt><dd>{{ selected.handoverResult?.content ?? selected['附注'] ?? '—' }}</dd></div>
          </dl>
        </section>

        <!-- 待确认清单：签到核对结果落到这里 -->
        <section class="dp-section" data-testid="checklist-section">
          <h4>待确认清单（签到核对结果）</h4>
          <ul class="dp-checklist" data-testid="checklist">
            <li
              v-for="item in selected.checklist ?? []"
              :key="item.itemId"
              class="dp-checklist__item"
              :data-testid="`checklist-item-${item.itemId}`"
              :data-state="item.state"
            >
              <div class="dp-checklist__head">
                <span class="dp-checklist__title">签到核对 · 演练原号 {{ item.drillNo }}</span>
                <span class="dp-badge" :class="checklistStateClass(item.state)" data-testid="checklist-state">{{ checklistStateText(item.state) }}</span>
              </div>
              <dl class="dp-kv dp-kv--compact">
                <div class="dp-kv__row"><dt>签注人</dt><dd>{{ item.endorser }}</dd></div>
                <div class="dp-kv__row"><dt>签注号</dt><dd>{{ item.endorsementId }}</dd></div>
                <div class="dp-kv__row"><dt>提交时间</dt><dd>{{ item.submittedAt }}</dd></div>
                <div class="dp-kv__row dp-kv__row--wide"><dt>签到依据</dt><dd>{{ item.basis }}</dd></div>
                <div class="dp-kv__row dp-kv__row--wide"><dt>核对结论</dt><dd>{{ item.conclusion }}</dd></div>
                <div v-if="item.note" class="dp-kv__row dp-kv__row--wide"><dt>清单说明</dt><dd>{{ item.note }}</dd></div>
              </dl>
            </li>
            <li v-if="!(selected.checklist ?? []).length" class="dp-muted">待确认清单为空：演练签到核对提交后会出现在这里。</li>
          </ul>
        </section>

        <!-- 等待原因 -->
        <div v-if="selected.waitingReason" class="dp-waiting" data-testid="waiting-reason" role="alert">
          <strong>交接仍待确认 · 等待原因</strong>
          <p>{{ selected.waitingReason }}</p>
        </div>

        <!-- 交接回执 -->
        <section v-if="selected.receipt" class="dp-receipt" data-testid="receipt-panel">
          <h4>交接回执（已办，重复确认保留本回执）</h4>
          <dl class="dp-kv dp-kv--compact">
            <div class="dp-kv__row"><dt>回执编号</dt><dd data-testid="receipt-no">{{ selected.receipt.receiptNo }}</dd></div>
            <div class="dp-kv__row"><dt>采用的演练原号</dt><dd data-testid="receipt-drill-no">{{ selected.receipt.drillNo }}</dd></div>
            <div class="dp-kv__row"><dt>实际采用签注人</dt><dd data-testid="receipt-endorser">{{ selected.receipt.endorser }}（{{ selected.receipt.endorsementId }}）</dd></div>
            <div class="dp-kv__row"><dt>签注提交时间</dt><dd>{{ selected.receipt.endorsementSubmittedAt }}</dd></div>
            <div class="dp-kv__row"><dt>实际确认人</dt><dd data-testid="receipt-confirmer">{{ selected.receipt.confirmer }}</dd></div>
            <div class="dp-kv__row"><dt>确认时间</dt><dd data-testid="receipt-confirmed-at">{{ selected.receipt.confirmedAt }}</dd></div>
          </dl>
          <p class="dp-muted">同一张交接原单的确认只生效一次；再次点击确认不会生成新回执。</p>
        </section>

        <!-- 办理区：按当前模拟经办人授权 -->
        <section class="dp-section dp-action-section" data-testid="turnover-action-section">
          <template v-if="isOwnerHere">
            <div class="dp-owner-actions">
              <button
                class="btn primary dp-confirm-btn"
                type="button"
                data-testid="confirm-turnover-btn"
                :disabled="acting"
                @click="doConfirm"
              >
                {{ selected.receipt ? '再次确认（保留已办回执）' : '确认交接' }}
              </button>
              <span class="dp-muted" data-testid="owner-confirm-hint">
                以原负责人「{{ ownerName(selected) }}」身份实际点击确认；系统按清单中的有效签到签注采用。
              </span>
            </div>
          </template>

          <template v-else-if="proxyHere">
            <div class="dp-blocked" data-testid="proxy-readonly-notice">
              <strong>代核员只读视图：你可以查看待办的签到依据和实际交接结果。</strong>
              <p>班组交接的确认权限归原负责人「{{ ownerName(selected) }}」；代核员不能确认交接，也不能改动交接回执。</p>
              <RouterLink class="btn" :to="`/drill?open=${drillNoOf(selected)}`" data-testid="goto-drill-signin">
                前往演练原单 {{ drillNoOf(selected) }} 查看 / 提交签到核对
              </RouterLink>
            </div>
          </template>

          <template v-else>
            <div class="dp-blocked dp-blocked--muted" data-testid="no-confirm-permission">
              <p>
                当前经办人「{{ operator?.name ?? '—' }}」没有本交接单的确认权限；
                交接确认归原负责人「{{ ownerName(selected) }}」。
              </p>
            </div>
          </template>
        </section>
      </div>
    </div>

    <!-- 登记新交接（与共享工作台一致的入口与 testid） -->
    <div v-if="showCreate" class="modal-backdrop" data-testid="create-modal" @click.self="showCreate = false">
      <form class="modal" @submit.prevent="submitCreate">
        <h3>登记班组交接</h3>
        <label v-for="field in meta.fields" :key="field" class="create-field">
          <span>{{ field }}</span>
          <input v-model="createValues[field]" :data-testid="`create-${field}`" :required="meta.fields.slice(0, 3).includes(field)" />
        </label>
        <div class="page-actions">
          <button class="btn" type="button" @click="showCreate = false">取消</button>
          <button class="btn primary" data-testid="submit-create" type="submit">确认登记</button>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { createEntry, moduleMeta } from '@/api/local-service'
import { confirmTurnover, listTurnoverCases, resolveOperator } from '@/api/drill-workflow'
import { operatorValue, bumpWorkflow } from '@/api/operator-state'
import { turnoverDrillNo, type ChecklistState, type TurnoverCaseRow } from '@/domain/drill-proxy'

const route = useRoute()
const meta = moduleMeta('turnover')

const cases = ref<TurnoverCaseRow[]>([])
const selectedNo = ref<string | null>(null)
const feedback = ref<{ kind: 'ok' | 'error' | 'info'; text: string } | null>(null)
const acting = ref(false)

const showCreate = ref(false)
const createValues = ref<Record<string, string>>({})

const operator = computed(() => resolveOperator(operatorValue.value))
const selected = computed<TurnoverCaseRow | null>(
  () => cases.value.find((row) => turnoverNo(row) === selectedNo.value) ?? null,
)

const pendingCount = computed(() => cases.value.filter((row) => row.status === '待确认' && !row.receipt).length)
const confirmedCount = computed(() => cases.value.filter((row) => !!row.receipt).length)
const blockedCount = computed(() =>
  cases.value.filter((row) => (row.checklist ?? []).some((i) => i.state === 'blocked-revoked' || i.state === 'waiting-replacement' || i.state === 'missing')).length,
)

function turnoverNo(row: TurnoverCaseRow): string {
  return String(row['登记编号'] ?? '')
}
function drillNoOf(row: TurnoverCaseRow): string {
  return turnoverDrillNo(row)
}
function displayField(row: TurnoverCaseRow, field: string): string {
  if (field === '关联演练原号') return drillNoOf(row) || '—'
  const value = row[field]
  return value === undefined || value === null || value === '' ? '—' : String(value)
}
function ownerName(row: TurnoverCaseRow): string {
  return String(row['负责人'] ?? '')
}

const isOwnerHere = computed(() => {
  const op = operator.value
  const row = selected.value
  return !!op && op.role === 'owner' && !!row && op.drillNo === drillNoOf(row) && op.name === ownerName(row)
})
const proxyHere = computed(() => {
  const op = operator.value
  const row = selected.value
  return !!op && op.role === 'proxy' && !!row && op.drillNo === drillNoOf(row)
})

function checklistStateText(state: ChecklistState): string {
  switch (state) {
    case 'ready': return '待原负责人确认'
    case 'blocked-revoked': return '授权已收回 · 需接替代核补核'
    case 'waiting-replacement': return '等待接替代核补核'
    case 'missing': return '缺少签到签注'
    case 'adopted': return '已采用'
    default: return state
  }
}
function checklistStateClass(state: ChecklistState): string {
  switch (state) {
    case 'adopted': return 'dp-badge--adopted'
    case 'ready': return 'dp-badge--ok'
    default: return 'dp-badge--revoked'
  }
}
function checklistSummary(row: TurnoverCaseRow): string {
  const items = row.checklist ?? []
  if (!items.length) return '无签到项'
  const adopted = items.some((i) => i.state === 'adopted')
  const blocked = items.some((i) => i.state === 'blocked-revoked' || i.state === 'waiting-replacement' || i.state === 'missing')
  if (adopted) return '签到已采用'
  if (blocked) return '需补核'
  return `签到待确认（${items.length}）`
}
function checklistBadgeClass(row: TurnoverCaseRow): string {
  const items = row.checklist ?? []
  if (items.some((i) => i.state === 'adopted')) return 'dp-badge--adopted'
  if (items.some((i) => i.state === 'blocked-revoked' || i.state === 'waiting-replacement' || i.state === 'missing')) return 'dp-badge--revoked'
  return 'dp-badge--ok'
}

function reload() {
  cases.value = listTurnoverCases()
}

function openDetail(no: string) {
  selectedNo.value = no
  feedback.value = null
}
function closeDetail() {
  selectedNo.value = null
  feedback.value = null
}

function doConfirm() {
  const row = selected.value
  if (!row) return
  acting.value = true
  // 确认链路全部为同步本地计算与小分片落盘，确保点击后首个定时回调尽快执行。
  // 不在此触发经办人花名册刷新：确认只改回执/清单，不改变授权花名册，
  // 以缩短点击到事件循环下一个定时回调之间的同步+渲染工作。
  const result = confirmTurnover(turnoverNo(row), operator.value)
  acting.value = false
  feedback.value = { kind: result.ok ? 'ok' : 'error', text: result.message }
  reload()
}

function openCreate() {
  createValues.value = Object.fromEntries(meta.fields.map((field) => [field, '']))
  showCreate.value = true
}
function submitCreate() {
  const result = createEntry(meta.key, createValues.value)
  if (!result.ok) {
    feedback.value = { kind: 'error', text: result.message }
    return
  }
  showCreate.value = false
  bumpWorkflow()
  reload()
}

function openFromQuery() {
  const open = route.query.open
  if (typeof open === 'string' && open) {
    reload()
    if (cases.value.some((row) => turnoverNo(row) === open)) openDetail(open)
  }
}

onMounted(() => {
  reload()
  openFromQuery()
})

watch(
  () => route.query.open,
  (open) => {
    if (typeof open === 'string' && open) {
      reload()
      if (cases.value.some((row) => turnoverNo(row) === open)) openDetail(open)
    }
  },
)
</script>
