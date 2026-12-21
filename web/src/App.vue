<template>
  <v-app>
    <v-app-bar v-if="authStore.token" color="surface" density="comfortable" flat border="b">
      <v-container class="d-flex align-center ga-2 py-0 app-bar-content">
        <v-btn :to="{ name: 'home' }" exact variant="text" color="primary" prepend-icon="mdi-view-grid-outline">
          Meine Kurse
        </v-btn>
        <v-btn
          v-if="authStore.canEdit"
          :to="{ name: 'questionPool' }"
          variant="text"
          color="primary"
          prepend-icon="mdi-archive-outline"
        >
          Aufgabenpool
        </v-btn>
        <v-spacer />
        <v-btn v-if="!isEmbedded" variant="text" @click="signOut">Abmelden</v-btn>
      </v-container>
    </v-app-bar>
    <v-main>
      <RouterView />
    </v-main>
  </v-app>
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'

import { isEmbedded } from '@/services/auth/fbsBridge'
import { forgetFeedbacksystemSession } from '@/services/auth/fbsOidc'
const authStore = useAuthStore()
function signOut() {
  forgetFeedbacksystemSession()
  authStore.clearToken()
  window.location.assign(`${import.meta.env.BASE_URL}login`)
}
</script>

<style scoped>
.app-bar-content {
  max-width: 1200px;
}
</style>
