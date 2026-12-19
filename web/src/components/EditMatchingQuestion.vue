<template>
  <div>
    <div class="d-flex align-center mb-1">
      <v-avatar size="24" color="primary" class="mr-2">
        <span class="text-caption font-weight-bold">1</span>
      </v-avatar>
      <h3 class="text-subtitle-1">Kategorien</h3>
    </div>
    <p class="text-caption text-medium-emphasis mb-3">
      Wohin soll einsortiert werden? Zum Beispiel „Vorteil“ und „Nachteil“.
    </p>

    <div
      v-for="(category, index) in configuration.categories"
      :key="category.id"
      class="d-flex align-center ga-2 mb-3"
    >
      <v-avatar size="28" color="primary" variant="tonal">
        <span class="text-caption">{{ index + 1 }}</span>
      </v-avatar>
      <v-text-field
        v-model="category.label"
        :label="`Kategorie ${index + 1}`"
        variant="outlined"
        density="compact"
        hide-details
      />
      <v-btn
        icon="mdi-delete-outline"
        variant="text"
        density="comfortable"
        :disabled="configuration.categories.length <= 1 || isCategoryReferenced(category.id)"
        :aria-label="categoryDeleteExplanation(category.id)"
        @click="removeCategory(index)"
      >
        <v-icon icon="mdi-delete-outline" />
        <v-tooltip activator="parent" location="top">
          {{ categoryDeleteExplanation(category.id) }}
        </v-tooltip>
      </v-btn>
    </div>
    <v-btn variant="tonal" prepend-icon="mdi-plus" @click="addCategory">Kategorie hinzufügen</v-btn>

    <v-divider class="my-6" />

    <div class="d-flex align-center mb-1">
      <v-avatar size="24" color="primary" class="mr-2">
        <span class="text-caption font-weight-bold">2</span>
      </v-avatar>
      <h3 class="text-subtitle-1">Zuzuordnende Elemente</h3>
    </div>
    <p class="text-caption text-medium-emphasis mb-3">
      Was soll einsortiert werden? Zu jedem Element gehört eine Kategorie.
    </p>

    <v-alert
      v-if="hasNoLabeledCategories"
      type="info"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      Zuerst mindestens eine Kategorie mit Bezeichnung anlegen, dann die Elemente zuordnen.
    </v-alert>

    <div
      v-for="(item, index) in configuration.items"
      :key="item.id"
      class="d-flex align-center ga-2 mb-3"
    >
      <v-avatar size="28" color="secondary" variant="tonal">
        <span class="text-caption">{{ index + 1 }}</span>
      </v-avatar>
      <div class="item-fields">
        <v-textarea
          v-model="item.text"
          :label="`Element ${index + 1}`"
          variant="outlined"
          rows="1"
          auto-grow
          density="compact"
          hide-details
        />
        <v-select
          v-model="item.correctCategoryId"
          :items="configuration.categories"
          item-title="label"
          item-value="id"
          item-color="primary"
          label="Kategorie"
          variant="outlined"
          density="compact"
          hide-details
          :disabled="hasNoLabeledCategories"
        />
      </div>
      <v-btn
        icon="mdi-delete-outline"
        variant="text"
        density="comfortable"
        @click="removeItem(index)"
      >
        <v-icon icon="mdi-delete-outline" />
        <v-tooltip activator="parent" location="top">Element entfernen</v-tooltip>
      </v-btn>
    </div>
    <v-btn
      variant="tonal"
      prepend-icon="mdi-plus"
      :disabled="hasNoLabeledCategories"
      @click="addItem"
    >
      Element hinzufügen
    </v-btn>
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import type Question from '@/model/Question'
import type { Matching } from '@/model/questionTypes/Matching'

const props = defineProps<{
  question: Question
}>()

const emit = defineEmits<{
  (event: 'update', question: Question): void
}>()

const configuration = computed(() => props.question.questionConfiguration as Matching)

function isCategoryReferenced(categoryId: string): boolean {
  return configuration.value.items.some((item) => item.correctCategoryId === categoryId)
}

function categoryDeleteExplanation(categoryId: string): string {
  if (isCategoryReferenced(categoryId)) {
    return 'Zugeordnete Elemente zuerst einer anderen Kategorie zuordnen oder entfernen'
  }
  return configuration.value.categories.length <= 1
    ? 'Es muss mindestens eine Kategorie geben'
    : 'Kategorie entfernen'
}

// Ohne benannte Kategorie wäre die Auswahl leer, deshalb ist der Bereich dann gesperrt.
const hasNoLabeledCategories = computed(
  () => !configuration.value.categories.some((category) => category.label?.trim())
)

function update(): void {
  emit('update', props.question)
}

function addCategory(): void {
  const id = crypto.randomUUID()
  configuration.value.categories.push({ id, label: '' })
  if (configuration.value.items.length === 0) {
    configuration.value.items.push({ id: crypto.randomUUID(), text: '', correctCategoryId: id })
  }
  update()
}

function removeCategory(index: number): void {
  if (configuration.value.categories.length <= 1) return

  const category = configuration.value.categories[index]
  if (!category || isCategoryReferenced(category.id)) return

  configuration.value.categories.splice(index, 1)
  update()
}

function addItem(): void {
  configuration.value.items.push({
    id: crypto.randomUUID(),
    text: '',
    correctCategoryId: configuration.value.categories[0]?.id ?? ''
  })
  update()
}

function removeItem(index: number): void {
  configuration.value.items.splice(index, 1)
  update()
}

watch(configuration, update, { deep: true })
</script>

<style scoped>
.item-fields {
  display: grid;
  flex: 1 1 auto;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 8px;
  min-width: 0;
}
</style>
