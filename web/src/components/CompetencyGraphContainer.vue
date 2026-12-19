<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import * as vNG from 'v-network-graph'
import type {
  CompetencyGraphEdgeData,
  CompetencyGraphNodeData
} from '@/composables/useCompetencyGraph'

defineProps<{
  graphNodes: Record<string, CompetencyGraphNodeData>
  graphEdges: Record<string, CompetencyGraphEdgeData>
  layouts: vNG.Layouts
  configs: ReturnType<typeof vNG.defineConfigs<CompetencyGraphNodeData, CompetencyGraphEdgeData>>
  eventHandlers: vNG.EventHandlers
  selectedNodes: string[]
  readonly?: boolean
}>()

const emit = defineEmits<{ (e: 'addCompetency'): void }>()

const zoomLevel = defineModel<number>('zoomLevel', { required: true })
const root = ref<HTMLElement>()
const graph = ref<vNG.VNetworkGraphInstance>()

const fit = () => void graph.value?.fitToContents()

/** Verschiebt den Graph, falls der angeklickte Punkt unter einem Bereich am rechten Rand läge. */
function keepLeftOf(clientX: number, reservedWidth: number) {
  if (!root.value) return
  const limit = root.value.getBoundingClientRect().right - reservedWidth
  if (clientX > limit) graph.value?.panBy({ x: limit - clientX, y: 0 })
}

// Ändert sich die Breite, etwa durch die Menüleiste, bleibt der ganze Graph sichtbar.
let observer: ResizeObserver | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let lastWidth = 0
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width
    const changed = lastWidth > 0 && Math.abs(width - lastWidth) > 1
    lastWidth = width
    if (!changed) return
    clearTimeout(timer)
    timer = setTimeout(fit, 150)
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  clearTimeout(timer)
})

defineExpose({ keepLeftOf })
</script>

<template>
  <div ref="root" class="graph-card">
    <v-network-graph
      ref="graph"
      v-model:zoom-level="zoomLevel"
      class="graph"
      :nodes="graphNodes"
      :edges="graphEdges"
      :layouts="layouts"
      :configs="configs"
      :selected-nodes="selectedNodes"
      :event-handlers="eventHandlers"
    />
    <div class="controls">
      <v-btn
        icon="mdi-plus"
        size="small"
        variant="outlined"
        aria-label="Vergrößern"
        title="Vergrößern"
        @click="zoomLevel *= 1.25"
      />
      <v-btn
        icon="mdi-minus"
        size="small"
        variant="outlined"
        aria-label="Verkleinern"
        title="Verkleinern"
        @click="zoomLevel /= 1.25"
      />
      <v-btn
        icon="mdi-fit-to-screen-outline"
        size="small"
        variant="outlined"
        aria-label="Ganzen Graph zeigen"
        title="Ganzen Graph zeigen"
        @click="fit"
      />
      <v-btn
        v-if="!readonly"
        color="primary"
        variant="flat"
        prepend-icon="mdi-plus"
        @click="emit('addCompetency')"
      >
        Neue Kompetenz
      </v-btn>
    </div>
  </div>
</template>

<style scoped>
.graph-card {
  position: relative;
  overflow: hidden;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgb(var(--v-theme-app-border));
  border-radius: 8px;
}

.graph {
  width: 100%;
  height: 100%;
}

.controls {
  position: absolute;
  top: 12px;
  left: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.controls :deep(.v-btn--icon) {
  background: rgb(var(--v-theme-surface));
  border-color: rgb(var(--v-theme-app-border-strong));
}
</style>
