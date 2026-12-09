<template>
  <section class="page dp-page" data-module="drill" data-testid="drill-page">
    <header class="page-head">
      <div>
        <h2>应急演练 · 签到代核</h2>
        <p class="page-desc">
          原负责人在演练原单指定代核员；代核员仅可提交本单签到核对，结果进入班组交接待确认清单；交接确认权归原负责人。
        </p>
      </div>
      <div class="page-actions">
        <button class="btn primary" data-testid="open-create" type="button" @click="openCreate">
          登记应急演练
        </button>
      </div>
    </header>

    <div class="stat-row">
      <article class="stat-card"><span class="stat-label">演练原单</span><strong class="stat-value">{{ cases.length }}</strong></article>
      <article class="stat-card"><span class="stat-label">有效代核授权</span><strong class="stat-value">{{ activeGrantCount }}</strong></article>
      <article class="stat-card"><span class="stat-label">正式签到签注</span><strong class="stat-value">{{ endorsementCount }}</strong></article>
      <article class="stat-card"><span class="stat-label">已采用签注完成交接</span><strong class="stat-value">{{ adoptedCount }}</strong></article>
    </div>

    <div class="table-scroll">
      <table class="data-table dp-table">
        <thead>
          <tr>
            <th>演练原号</th>
            <th>站点</th>
            <th>演练主题</th>
            <th>原负责人</th>
            <th>代核员 / 授权</th>
            <th>签到签注</th>
            <th>关联交接单</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in cases"
            :key="String(row.id)"
            :data-testid="`drill-row-${row.id}`"
            :data-drill-no="drillNo(row)"
            :data-status="String(row.status)"
            :class="{ 'dp-row-active': selectedNo === drillNo(row) }"
          >
            <td class="dp-no-cell">{{ drillNo(row) }}</td>
            <td>{{ row['站点'] ?? '—' }}</td>
            <td>{{ row['演练主题'] ?? '—' }}</td>
            <td>{{ ownerName(row) }}</td>
            <td>
              <template v-if="activeGrant(row)">
                <span class="dp-badge" :class="activeGrant(row)?.status === 'active' ? 'dp-badge--ok' : 'dp-badge--muted'">
                  {{ activeGrant(row)?.proxyName }} · {{ activeGrant(row)?.status === 'active' ? '授权有效' : '已收回' }}
                </span>
              </template>
              <span v-else class="dp-muted">未指定</span>
            </td>
            <td>{{ endorsements(row).length }} 份</td>
            <td>
              <RouterLink v-if="linkedTurnoverNo(row)" class="dp-link" :to="`/turnover?open=${linkedTurnoverNo(row)}`">
                {{ linkedTurnoverNo(row) }}
              </RouterLink>
              <span v-else class="dp-muted">—</span>
            </td>
            <td>{{ row.status }}</td>
            <td class="row-actions">
              <button class="link" type="button" :data-testid="`drill-open-${drillNo(row)}`" @click="openDetail(drillNo(row))">
                查看演练原单
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 演练原单详情 / 代核办理 -->
    <div v-if="selected" class="modal-backdrop" data-testid="drill-detail-backdrop" @click.self="closeDetail">
      <div class="modal dp-modal" data-testid="drill-detail" role="dialog" aria-label="演练原单详情">
        <div class="dp-modal__head">
          <div>
            <h3>演练原单 {{ drillNo(selected) }}</h3>
            <p class="dp-sub">{{ selected['站点'] ?? '' }} · {{ selected['演练主题'] }}</p>
          </div>
          <button class="btn ghost" type="button" data-testid="drill-detail-close" @click="closeDetail">关闭</button>
        </div>

        <div v-if="feedback" class="dp-feedback" :class="`dp-feedback--${feedback.kind}`" data-testid="drill-feedback" role="status">
          {{ feedback.text }}
        </div>

        <!-- 原单字段 -->
        <section class="dp-section" data-testid="drill-fields">
          <h4>演练原单信息</h4>
          <dl class="dp-kv">
            <div v-for="field in meta.fields" :key="field" class="dp-kv__row">
              <dt>{{ field }}</dt>
              <dd>{{ selected[field] ?? '—' }}</dd>
            </div>
            <div class="dp-kv__row"><dt>站点</dt><dd>{{ selected['站点'] ?? '—' }}</dd></div>
          </dl>
        </section>

        <!-- 代核授权 -->
        <section class="dp-section" data-testid="grant-panel">
          <h4>代核授权（原负责人逐单指定）</h4>
          <ul class="dp-grant-list" data-testid="grant-history">
            <li v-for="grant in grants(selected)" :key="grant.grantId" class="dp-grant-item" :data-testid="`grant-${grant.grantId}`">
              <div class="dp-grant-item__main">
                <strong>代核员「{{ grant.proxyName }}」</strong>
                <span class="dp-badge" :class="grant.status === 'active' ? 'dp-badge--ok' : 'dp-badge--revoked'">
                  {{ grant.status === 'active' ? '授权有效' : '资格已收回' }}
                </span>
                <span class="dp-muted">授权号 {{ grant.grantId }}</span>
              </div>
              <div class="dp-grant-item__meta">
                指定人：{{ grant.grantedBy }} ｜ 指定时间：{{ grant.grantedAt }}
                <template v-if="grant.status === 'revoked'">
                  ｜ 收回人：{{ grant.revokedBy ?? '—' }} ｜ 收回时间：{{ grant.revokedAt ?? '—' }}
                </template>
              </div>
            </li>
            <li v-if="!grants(selected).length" class="dp-muted">尚未指定代核员。</li>
          </ul>

          <!-- 原负责人操作区 -->
          <div v-if="isOwnerHere" class="dp-action-box" data-testid="owner-grant-actions">
            <template v-if="activeGrant(selected)?.status === 'active' && !revokeArmed">
              <button class="btn" type="button" data-testid="revoke-proxy-btn" @click="armRevoke">
                收回代核资格（{{ activeGrant(selected)?.proxyName }}）
              </button>
            </template>
            <template v-else-if="activeGrant(selected)?.status === 'active' && revokeArmed">
              <p class="dp-warn-text" data-testid="revoke-confirm-text">
                确认收回代核员「{{ activeGrant(selected)?.proxyName }}」在本单的代核资格？其已提交的签到签注会保留。
              </p>
              <div class="dp-inline-actions">
                <button class="btn danger" type="button" data-testid="revoke-proxy-confirm" :disabled="acting" @click="doRevoke">
                  确认收回
                </button>
                <button class="btn ghost" type="button" data-testid="revoke-proxy-cancel" @click="revokeArmed = false">取消</button>
              </div>
            </template>

            <template v-else>
              <button v-if="!showGrantForm" class="btn primary" type="button" data-testid="grant-proxy-open" @click="openGrantForm">
                指定代核员
              </button>
              <form v-else class="dp-inline-form" data-testid="grant-form" @submit.prevent="doDesignate">
                <label class="dp-field">
                  <span>代核员姓名（模拟经办人）</span>
                  <input
                    v-model="grantName"
                    data-testid="grant-proxy-name"
                    list="dp-staff-names"
                    placeholder="如：陆"
                    required
                  />
                </label>
                <datalist id="dp-staff-names">
                  <option v-for="name in staffNames" :key="name" :value="name"></option>
                </datalist>
                <div class="dp-inline-actions">
                  <button class="btn primary" type="submit" data-testid="grant-proxy-submit" :disabled="acting">确认指定</button>
                  <button class="btn ghost" type="button" data-testid="grant-proxy-cancel" @click="showGrantForm = false">取消</button>
                </div>
              </form>
            </template>
          </div>

          <!-- 代核员视角：可提交 -->
          <div v-else-if="activeProxyGrant" class="dp-action-box dp-signin-box" data-testid="signin-entry">
            <h5>签到核对提交（仅本单 {{ drillNo(selected) }}）</h5>
            <form class="dp-signin-form" data-testid="signin-form" @submit.prevent="doSubmitSignin">
              <div class="dp-signin-grid">
                <label class="dp-field">
                  <span>签到时间</span>
                  <input v-model="signForm.signInTime" data-testid="signin-time" placeholder="2026-12-09 08:30:00" />
                </label>
                <label class="dp-field">
                  <span>签到地点 / 点位</span>
                  <input v-model="signForm.signInPlace" data-testid="signin-place" placeholder="如：北站站控室签到点" />
                </label>
              </div>
              <label class="dp-field">
                <span>签到依据（签到表 / 点位核对事实）</span>
                <textarea v-model="signForm.signInBasis" rows="3" data-testid="signin-basis" placeholder="核对了哪些签到事实、到场人数与点位" required></textarea>
              </label>
              <label class="dp-field">
                <span>核对结论</span>
                <input v-model="signForm.checkConclusion" data-testid="signin-conclusion" placeholder="签到齐全，核对通过。" />
              </label>
              <div class="dp-inline-actions">
                <button class="btn primary" type="submit" data-testid="submit-signin" :disabled="acting">
                  提交签到核对
                </button>
                <span class="dp-muted">提交后结果将进入交接单 {{ linkedTurnoverNo(selected) ?? '—' }} 的待确认清单</span>
              </div>
            </form>
          </div>

          <!-- 已收回资格的代核员 -->
          <div v-else-if="revokedProxyHere" class="dp-blocked" data-testid="signin-blocked">
            <strong>代核资格已收回，不能再次提交或改动签到。</strong>
            <p>「{{ operator?.name }}」在本单的授权已由原负责人收回；其在授权有效时正式提交的签注仍保留在下方记录中，供交接确认核对。</p>
          </div>

          <!-- 其他经办人 -->
          <div v-else class="dp-blocked dp-blocked--muted" data-testid="grant-readonly">
            <p>
              当前经办人「{{ operator?.name ?? '—' }}」{{ operator?.role === 'proxy' ? `只被授权核对 ${operator.drillNo}，` : '' }}
              不是本演练原单 {{ drillNo(selected) }} 的有效代核员；授权指定与签到提交仅原负责人 / 本单代核员可办理。
            </p>
          </div>
        </section>

        <!-- 签到签注记录 -->
        <section class="dp-section" data-testid="endorsement-section">
          <h4>签到签注记录（保留全部历史，可分清原签注与实际采用签注）</h4>
          <div class="dp-endorsement-list" data-testid="endorsement-list">
            <article
              v-for="e in endorsements(selected)"
              :key="e.endorsementId"
              class="dp-endorsement"
              :class="{ 'dp-endorsement--adopted': !!e.adoptedReceiptNo }"
              :data-testid="`endorsement-${e.endorsementId}`"
            >
              <header class="dp-endorsement__head">
                <strong>{{ e.endorsementId }}</strong>
                <span class="dp-badge dp-badge--person">签注人：{{ e.proxyName }}</span>
                <span class="dp-badge" :class="e.kind === 'replacement' ? 'dp-badge--replace' : 'dp-badge--initial'">
                  {{ e.kind === 'replacement' ? '接替代核补核签注' : '原签注' }}
                </span>
                <span class="dp-badge dp-badge--ok">提交时代核授权有效</span>
                <span v-if="e.adoptedReceiptNo" class="dp-badge dp-badge--adopted" data-testid="endorsement-adopted">
                  实际采用签注
                </span>
              </header>
              <dl class="dp-kv dp-kv--compact">
                <div class="dp-kv__row"><dt>正式提交时间</dt><dd>{{ e.submittedAt }}</dd></div>
                <div class="dp-kv__row"><dt>签到时间</dt><dd>{{ e.signInTime }}</dd></div>
                <div class="dp-kv__row"><dt>签到地点</dt><dd>{{ e.signInPlace || '—' }}</dd></div>
                <div class="dp-kv__row dp-kv__row--wide"><dt>签到依据</dt><dd>{{ e.signInBasis }}</dd></div>
                <div class="dp-kv__row dp-kv__row--wide"><dt>核对结论</dt><dd>{{ e.checkConclusion }}</dd></div>
              </dl>
              <p v-if="e.adoptedReceiptNo" class="dp-adopt-line" data-testid="endorsement-adoption-line">
                采用回执 {{ e.adoptedReceiptNo }} ｜ 采用时间 {{ e.adoptedAt }} ｜ 实际确认人「{{ e.adoptedBy }}」
              </p>
            </article>
            <p v-if="!endorsements(selected).length" class="dp-muted">暂无签到签注；代核员提交后在此留档。</p>
          </div>
        </section>

        <!-- 真实采用结论 -->
        <section v-if="selected.lastAdoption" class="dp-adoption-banner" data-testid="adoption-banner">
          <h4>本次交接确认的真实采用结果</h4>
          <p>
            演练原号 <strong>{{ drillNo(selected) }}</strong> ｜
            实际采用签注人 <strong>{{ selected.lastAdoption.endorser }}</strong>
            （{{ selected.lastAdoption.endorsementId }}）｜
            实际确认人 <strong>{{ selected.lastAdoption.confirmedBy }}</strong> ｜
            确认时间 {{ selected.lastAdoption.confirmedAt }} ｜
            交接回执 {{ selected.lastAdoption.receiptNo }}
          </p>
        </section>
      </div>
    </div>

    <!-- 登记新演练（与共享工作台一致的入口与 testid） -->
    <div v-if="showCreate" class="modal-backdrop" data-testid="create-modal" @click.self="showCreate = false">
      <form class="modal" @submit.prevent="submitCreate">
        <h3>登记应急演练</h3>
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
import {
  designateProxy,
  listDrillCases,
  listTurnoverCases,
  resolveOperator,
  revokeProxy,
  submitSignin,
} from '@/api/drill-workflow'
import { operatorValue, bumpWorkflow } from '@/api/operator-state'
import { formatNow, turnoverDrillNo, type DrillCaseRow, type SigninInput, type TurnoverCaseRow } from '@/domain/drill-proxy'

const route = useRoute()
const meta = moduleMeta('drill')

const cases = ref<DrillCaseRow[]>([])
const turnovers = ref<TurnoverCaseRow[]>([])
const selectedNo = ref<string | null>(null)
const feedback = ref<{ kind: 'ok' | 'error' | 'info'; text: string } | null>(null)
const acting = ref(false)

const showCreate = ref(false)
const createValues = ref<Record<string, string>>({})

const showGrantForm = ref(false)
const grantName = ref('')
const revokeArmed = ref(false)
const signForm = ref<SigninInput>({
  signInTime: formatNow(),
  signInPlace: '',
  signInBasis: '',
  checkConclusion: '签到齐全，核对通过。',
})

const staffNames = ['周', '陆', '苏晓', '吴启', '郑和', '王序', '冯安', '褚实']

const operator = computed(() => resolveOperator(operatorValue.value))
const selected = computed<DrillCaseRow | null>(
  () => cases.value.find((row) => String(row['登记编号']) === selectedNo.value) ?? null,
)

const activeGrantCount = computed(() => cases.value.filter((row) => activeGrant(row)?.status === 'active').length)
const endorsementCount = computed(() => cases.value.reduce((sum, row) => sum + endorsements(row).length, 0))
const adoptedCount = computed(() => cases.value.filter((row) => !!row.lastAdoption).length)

function drillNo(row: DrillCaseRow): string {
  return String(row['登记编号'] ?? '')
}
function ownerName(row: DrillCaseRow): string {
  return String(row['负责人'] ?? '')
}
function grants(row: DrillCaseRow) {
  return row.proxyGrants ?? []
}
function endorsements(row: DrillCaseRow) {
  return [...(row.endorsements ?? [])].sort((a, b) => a.sequence - b.sequence)
}
function activeGrant(row: DrillCaseRow) {
  const active = grants(row).filter((g) => g.status === 'active')
  return active[active.length - 1]
}
function linkedTurnoverNo(row: DrillCaseRow): string {
  const linked = turnovers.value.find((t) => turnoverDrillNo(t) === drillNo(row))
  return linked ? String(linked['登记编号']) : ''
}

const isOwnerHere = computed(() => {
  const op = operator.value
  const row = selected.value
  return !!op && op.role === 'owner' && !!row && op.drillNo === drillNo(row) && op.name === ownerName(row)
})
const activeProxyGrant = computed(() => {
  const op = operator.value
  const row = selected.value
  if (!op || op.role !== 'proxy' || !row || op.drillNo !== drillNo(row)) return undefined
  const grant = activeGrant(row)
  return grant && grant.proxyName === op.name && grant.status === 'active' ? grant : undefined
})
const revokedProxyHere = computed(() => {
  const op = operator.value
  const row = selected.value
  if (!op || op.role !== 'proxy' || !row || op.drillNo !== drillNo(row)) return false
  return grants(row).some((g) => g.proxyName === op.name && g.status === 'revoked')
})

function reload() {
  cases.value = listDrillCases()
  turnovers.value = listTurnoverCases()
}

function openDetail(no: string) {
  selectedNo.value = no
  feedback.value = null
  showGrantForm.value = false
  grantName.value = ''
  revokeArmed.value = false
  signForm.value = { signInTime: formatNow(), signInPlace: '', signInBasis: '', checkConclusion: '签到齐全，核对通过。' }
}
function closeDetail() {
  selectedNo.value = null
  feedback.value = null
}

function openGrantForm() {
  showGrantForm.value = true
  grantName.value = ''
  feedback.value = null
}
function armRevoke() {
  revokeArmed.value = true
  feedback.value = null
}

function doDesignate() {
  const row = selected.value
  if (!row) return
  acting.value = true
  const result = designateProxy(drillNo(row), grantName.value, operator.value)
  acting.value = false
  feedback.value = { kind: result.ok ? 'ok' : 'error', text: result.message }
  if (result.ok) {
    showGrantForm.value = false
    grantName.value = ''
    bumpWorkflow()
    reload()
  }
}

function doRevoke() {
  const row = selected.value
  if (!row) return
  acting.value = true
  const result = revokeProxy(drillNo(row), operator.value)
  acting.value = false
  revokeArmed.value = false
  feedback.value = { kind: result.ok ? 'ok' : 'error', text: result.message }
  if (result.ok) {
    bumpWorkflow()
    reload()
  }
}

function doSubmitSignin() {
  const row = selected.value
  if (!row) return
  acting.value = true
  const result = submitSignin(drillNo(row), { ...signForm.value }, operator.value)
  acting.value = false
  feedback.value = { kind: result.ok ? 'ok' : 'error', text: result.message }
  if (result.ok) {
    signForm.value = { signInTime: formatNow(), signInPlace: '', signInBasis: '', checkConclusion: '签到齐全，核对通过。' }
    bumpWorkflow()
    reload()
  }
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
    if (cases.value.some((row) => drillNo(row) === open)) openDetail(open)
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
      if (cases.value.some((row) => drillNo(row) === open)) openDetail(open)
    }
  },
)
</script>
