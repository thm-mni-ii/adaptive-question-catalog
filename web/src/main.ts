import { createApp } from 'vue'
import { createPinia } from 'pinia'
import VNetworkGraph from 'v-network-graph'
import 'v-network-graph/lib/style.css'

import App from './App.vue'

import router from './router'

import { registerPlugins } from './plugins'
import vuetify from './plugins/vuetify'

import { isEmbedded } from './services/auth/fbsBridge'
import { isFeedbacksystemCallback, handOverFeedbacksystemRenewal, resumeFeedbacksystemSession } from './services/auth/fbsOidc'

if (isEmbedded && isFeedbacksystemCallback()) {
  handOverFeedbacksystemRenewal()
} else {
const pinia = createPinia()
const app = createApp(App)
registerPlugins()

app.use(pinia)
app.use(router)
app.use(vuetify)
app.use(VNetworkGraph)
if (!isEmbedded) resumeFeedbacksystemSession()
app.mount('#app')
}
