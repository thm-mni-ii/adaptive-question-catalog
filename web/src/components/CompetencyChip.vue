<script setup lang="ts">
defineProps<{ name: string }>()
</script>

<template>
  <v-chip color="primary" variant="tonal" class="competency-chip font-weight-medium">
    {{ name }}
  </v-chip>
</template>

<style scoped>
/* Lange Kompetenznamen umbrechen statt abschneiden. */
.competency-chip {
  height: auto;
  min-height: 32px;
  padding-block: 4px;
  white-space: normal;
}
</style>
