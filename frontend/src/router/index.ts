import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'
import DrillView from '@/views/drill/DrillView.vue'
import TurnoverView from '@/views/turnover/TurnoverView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/drill', name: 'drill', component: DrillView },
    { path: '/turnover', name: 'turnover', component: TurnoverView },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
