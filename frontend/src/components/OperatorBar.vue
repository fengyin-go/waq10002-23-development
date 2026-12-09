<template>
  <div class="operator-bar" data-testid="operator-bar" :data-current-operator="operatorValue">
    <span class="operator-bar__label">模拟经办人</span>
    <select
      class="operator-bar__select"
      data-testid="operator-select"
      :value="operatorValue"
      aria-label="切换模拟经办人"
      @change="onChange"
    >
      <optgroup label="原负责人（指定/收回代核员、确认交接）">
        <option v-for="op in ownerOptions" :key="op.value" :value="op.value">{{ op.label }}</option>
      </optgroup>
      <optgroup label="代核员（仅可提交本单签到核对、交接单只读）">
        <option v-for="op in proxyOptions" :key="op.value" :value="op.value">{{ op.label }}</option>
      </optgroup>
    </select>
    <span class="operator-bar__chip" data-testid="operator-current">
      当前：{{ currentLabel }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { buildRoster } from '@/api/drill-workflow'
import { operatorValue, setOperatorValue, workflowTick } from '@/api/operator-state'
import type { OperatorOption } from '@/domain/drill-proxy'

const roster = ref<OperatorOption[]>([])

function refreshRoster() {
  roster.value = buildRoster()
}

onMounted(refreshRoster)
watch(workflowTick, refreshRoster)

const ownerOptions = computed(() => roster.value.filter((op) => op.role === 'owner'))
const proxyOptions = computed(() => roster.value.filter((op) => op.role === 'proxy'))

const currentLabel = computed(() => {
  const matched = roster.value.find((op) => op.value === operatorValue.value)
  return matched ? matched.label : operatorValue.value
})

function onChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  setOperatorValue(value)
}
</script>
