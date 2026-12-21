<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { OutlineTopic } from '@/composables/courseOutline'

const props = defineProps<{
  topics: OutlineTopic[]
  selectedId?: string
  questionCount: number
}>()
const emit = defineEmits<{ (e: 'select', id: string): void; (e: 'add'): void }>()

const search = ref('')
const openTopics = ref<string[]>([])

const visibleTopics = computed(() => {
  const term = search.value?.trim().toLowerCase()
  return props.topics
    .map((topic) => ({
      competency: topic.competency,
      hasChildren: topic.items.some((item) => item.depth > 0),
      ownQuestions: topic.items.find((item) => item.depth === 0)?.questions.length ?? 0,
      items: topic.items.filter(
        (item) =>
          item.depth > 0 &&
          (!term ||
            item.competency.name.toLowerCase().includes(term) ||
            topic.competency.name.toLowerCase().includes(term))
      )
    }))
    .filter(
      (topic) => !term || topic.items.length || topic.competency.name.toLowerCase().includes(term)
    )
})

const isOpen = (id: string) => !!search.value?.trim() || openTopics.value.includes(id)

function toggle(id: string) {
  openTopics.value = openTopics.value.includes(id)
    ? openTopics.value.filter((item) => item !== id)
    : [...openTopics.value, id]
}

// Die gewählte Kompetenz ist immer sichtbar.
watch(
  () => [props.selectedId, props.topics.length] as const,
  ([id]) => {
    const topic = props.topics.find(
      (item) =>
        item.competency.id === id || item.items.some((child) => child.competency.id === id)
    )
    if (topic && !openTopics.value.includes(topic.competency.id)) {
      openTopics.value = [...openTopics.value, topic.competency.id]
    }
  },
  { immediate: true }
)
</script>

<template>
  <nav class="tree" aria-label="Aufbau des Kurses" data-tour="tree">
    <div class="tree__all pa-2">
      <button
        type="button"
        class="row"
        :class="{ 'row--active': selectedId === 'alle' }"
        @click="emit('select', 'alle')"
      >
        <v-icon icon="mdi-format-list-bulleted" size="20" />
        <span class="row__name">Alle Aufgaben</span>
        <span class="row__count">{{ questionCount }}</span>
      </button>
    </div>

    <div class="px-3 pt-3 pb-2">
      <div class="d-flex align-center mb-2">
        <h2 class="text-subtitle-1 font-weight-bold flex-grow-1 pl-1">Kompetenzen</h2>
        <v-btn
          size="small"
          variant="tonal"
          color="primary"
          prepend-icon="mdi-plus"
          aria-label="Neue Kompetenz anlegen"
          data-tour="add-competency"
          @click="emit('add')"
        >
          Neu
        </v-btn>
      </div>
      <v-text-field
        v-if="topics.length"
        v-model="search"
        placeholder="Suchen"
        aria-label="Kompetenzen durchsuchen"
        prepend-inner-icon="mdi-magnify"
        variant="solo-filled"
        flat
        density="compact"
        hide-details
        clearable
      />
    </div>

    <div class="tree__scroll px-2 pb-2">
      <div v-for="topic in visibleTopics" :key="topic.competency.id" class="mt-1">
        <div class="row" :class="{ 'row--active': selectedId === topic.competency.id }">
          <button
            type="button"
            class="row__toggle"
            :class="{ invisible: !topic.hasChildren }"
            :aria-expanded="isOpen(topic.competency.id)"
            :aria-label="`${topic.competency.name} auf- oder zuklappen`"
            @click="toggle(topic.competency.id)"
          >
            <v-icon
              :icon="isOpen(topic.competency.id) ? 'mdi-chevron-down' : 'mdi-chevron-right'"
              size="20"
            />
          </button>
          <button
            type="button"
            class="row__name row__name--topic"
            @click="emit('select', topic.competency.id)"
          >
            {{ topic.competency.name }}
          </button>
          <span
            v-if="topic.ownQuestions || !topic.hasChildren"
            class="row__count"
            :aria-label="`${topic.ownQuestions} Aufgaben`"
          >{{ topic.ownQuestions }}</span>
        </div>

        <div v-if="isOpen(topic.competency.id) && topic.items.length" class="children">
          <button
            v-for="item in topic.items"
            :key="item.competency.id"
            type="button"
            class="row"
            :class="{ 'row--active': selectedId === item.competency.id }"
            :style="{ paddingLeft: `${12 + (item.depth - 1) * 16}px` }"
            @click="emit('select', item.competency.id)"
          >
            <span class="row__name">{{ item.competency.name }}</span>
            <span
              class="row__count"
              :aria-label="`${item.questions.length} Aufgaben`"
            >{{ item.questions.length }}</span>
          </button>
        </div>
      </div>

      <p v-if="search && !visibleTopics.length" class="text-body-2 text-medium-emphasis pa-3 mb-0">
        Nichts gefunden.
      </p>
    </div>
  </nav>
</template>

<style scoped>
.tree {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.tree__scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}

.tree__all {
  border-bottom: 1px solid rgb(var(--v-theme-app-border-strong));
}

.children {
  margin-left: 18px;
  padding-left: 6px;
  border-left: 1px solid rgb(var(--v-theme-app-border-strong));
}

.row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 38px;
  padding: 6px 10px;
  border-radius: 8px;
  text-align: left;
  font-size: 0.9375rem;
  line-height: 1.3;
  color: rgb(var(--v-theme-app-text-primary));
}

.row:hover {
  background: rgba(var(--v-theme-primary), 0.06);
}

.row--active,
.row--active:hover {
  background: rgba(var(--v-theme-primary), 0.14);
  color: rgb(var(--v-theme-primary-dark));
  font-weight: 600;
}

.row button:focus-visible,
button.row:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}

.row__toggle {
  flex: none;
  margin-left: -4px;
}

.invisible {
  visibility: hidden;
}

.row__name {
  flex: 1 1 auto;
  min-width: 0;
  text-align: left;
  overflow-wrap: anywhere;
}

.row__name--topic {
  font-weight: 600;
}

.row__count {
  flex: none;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  color: rgb(var(--v-theme-app-text-secondary));
}
</style>
