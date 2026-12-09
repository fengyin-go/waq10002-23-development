import { createApp } from 'vue'

import App from './App.vue'
import router from './router'
import { installPatrolHook } from './api/debug-hook'
import './styles/global.css'

installPatrolHook()

const app = createApp(App)
app.use(router)
app.mount('#app')
