<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import competencyService from '@/services/competency.service'
import type { Competency } from '@/model/types'

const props = defineProps<{
  competencyIds?: string[]
  /** Nur Kompetenzen dieses Kurses anbieten (bereits zugeordnete bleiben sichtbar). */
  courseId?: string
}>()

const emit = defineEmits<{
  (e: 'update-competency-ids', newCompetencyIds: string[]): void
}>()

const localCompetencyIds = ref<string[]>([...(props.competencyIds ?? [])])
const competencies = ref<Competency[]>([])

watch(
  () => props.competencyIds,
  (newIds) => {
    if (
      Array.isArray(newIds) &&
      JSON.stringify(localCompetencyIds.value) !== JSON.stringify(newIds)
    ) {
      localCompetencyIds.value = [...newIds]
    }
  },
  { immediate: true }
)

watch(
  localCompetencyIds,
  (newIds) => {
    if (JSON.stringify(props.competencyIds) !== JSON.stringify(newIds)) {
      emit('update-competency-ids', [...newIds])
    }
  },
  { deep: true }
)

const orderedCompetencies = computed(() => {
  const available = competencies.value.filter(
    (competency) =>
      !props.courseId ||
      competency.courseIds?.includes(props.courseId) ||
      localCompetencyIds.value.includes(competency.id)
  )
  const availableIds = new Set(available.map((competency) => competency.id))
  const byParent = new Map<string | null, Competency[]>()
  for (const competency of available) {
    const parentId =
      competency.parentId && availableIds.has(competency.parentId) ? competency.parentId : null
    if (!byParent.has(parentId)) {
      byParent.set(parentId, [])
    }
    byParent.get(parentId)!.push(competency)
  }
  for (const siblings of byParent.values()) {
    siblings.sort((a, b) => a.name.localeCompare(b.name))
  }

  const result: { competency: Competency; depth: number }[] = []
  const visit = (parentId: string | null, depth: number) => {
    for (const competency of byParent.get(parentId) ?? []) {
      result.push({ competency, depth })
      visit(competency.id, depth + 1)
    }
  }
  visit(null, 0)
  return result
})

/** Zeigt die ID, solange die Kompetenzen noch laden. */
const competencyName = (competencyId: string): string =>
  competencies.value.find((c) => c.id === competencyId)?.name ?? competencyId

const treePrefix = (depth: number) => `${'─'.repeat(Math.max(0, depth - 1))}└ `

onMounted(async () => {
  try {
    const res = await competencyService.getAllCompetencies()
    competencies.value = res.data
  } catch (error) {
    console.error('Fehler beim Laden der Kompetenzen:', error)
  }
})
</script>

<template>
  <v-autocomplete
    v-model="localCompetencyIds"
    :items="orderedCompetencies"
    item-title="competency.name"
    item-value="competency.id"
    item-color="primary"
    label="Kompetenz"
    hint="Was übt diese Aufgabe? Meist reicht eine Kompetenz."
    persistent-hint
    variant="outlined"
    chips
    clear-on-select
    no-data-text="Keine Kompetenz gefunden"
    closable-chips
    multiple
  >
    <template #item="{ props: itemProps, item }">
      <v-list-item
        v-bind="itemProps"
        :title="undefined"
        :style="{ paddingLeft: `${16 + (item.raw?.depth ?? 0) * 20}px` }"
      >
        <span v-if="(item.raw?.depth ?? 0) > 0" class="text-medium-emphasis">{{
          treePrefix(item.raw?.depth ?? 0)
        }}</span
        >{{ item.raw?.competency?.name ?? competencyName(item.value) }}
      </v-list-item>
    </template>
    <template #chip="{ props: chipProps, item }">
      <v-chip v-bind="chipProps">
        <strong>{{ item.raw?.competency?.name ?? competencyName(item.value) }}</strong>
      </v-chip>
    </template>
  </v-autocomplete>
</template>
