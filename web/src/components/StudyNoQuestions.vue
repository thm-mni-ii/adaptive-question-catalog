<script setup lang="ts">
defineEmits<{ (e: 'back'): void }>()
</script>

<template>
  <v-card flat border rounded="lg" class="text-center pa-8">
    <v-icon size="56" color="warning" class="mb-4">mdi-alert-circle-outline</v-icon>
    <h2 class="text-h5 mb-2">Keine Aufgaben verfügbar</h2>
    <p class="text-medium-emphasis mb-6">Für diese Übung gibt es keine weiteren Aufgaben.</p>
    <v-btn color="primary" @click="$emit('back')">Zurück zum Kurs</v-btn>
  </v-card>
</template>
