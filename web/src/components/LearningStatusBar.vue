<script setup lang="ts">
import { computed } from 'vue'
import { LEARNING_STATUSES, type LearningStatusCounts } from '@/composables/studyProgress'

const props = withDefaults(defineProps<{ counts: LearningStatusCounts; height?: number }>(), {
  height: 12
})

const segments = computed(() =>
  LEARNING_STATUSES.filter((status) => props.counts[status.value] > 0).map((status) => ({
    ...status,
    count: props.counts[status.value]
  }))
)
const description = computed(() =>
  segments.value.map((segment) => `${segment.label}: ${segment.count}`).join(', ')
)
</script>

<template>
  <div
    class="status-bar"
    role="img"
    :aria-label="`Lernstand. ${description}`"
    :title="description"
    :style="{ height: `${height}px` }"
  >
    <div
      v-for="segment in segments"
      :key="segment.value"
      :style="{ flexGrow: segment.count, background: segment.color }"
    />
  </div>
</template>

<style scoped>
.status-bar {
  display: flex;
  gap: 2px;
  width: 100%;
  border-radius: 999px;
  overflow: hidden;
}

.status-bar > div {
  flex-basis: 0;
  min-width: 6px;
}
</style>
