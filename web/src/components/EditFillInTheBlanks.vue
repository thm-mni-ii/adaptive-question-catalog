<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type Question from '@/model/Question'
import type FillInTheBlanks from '@/model/questionTypes/FillInTheBlanks'
import { gapPartsToText, textToGapParts, type TextPart } from '@/composables/gapText'

const props = defineProps<{ question: Question }>()
const emit = defineEmits<{ (e: 'update', question: Question): void }>()

const configuration = computed(() => props.question.questionConfiguration as FillInTheBlanks)
const text = ref(gapPartsToText(configuration.value.textParts))
const gaps = computed(() => configuration.value.textParts.filter((part) => part.isBlank))
/** Merkt sich Lücken, die beim Umschreiben des Textes kurz verschwinden. */
let known: TextPart[] = []

function update(change: Partial<FillInTheBlanks>) {
  emit('update', {
    ...props.question,
    questionConfiguration: { ...configuration.value, ...change }
  })
}

function updateText(value: string) {
  text.value = value
  known = [...gaps.value, ...known].slice(0, 50)
  update({ textParts: textToGapParts(value, configuration.value.textParts, known) })
}

function updateDistractors(order: number, values: string[]) {
  update({
    textParts: configuration.value.textParts.map((part) =>
      part.order === order
        ? {
            ...part,
            distractors: [...new Set(values.map((value) => value.trim()))].filter(
              (value) => value && value !== part.text
            )
          }
        : part
    )
  })
}

/** Setzt die Auswahl in Klammern oder fügt ein leeres Klammerpaar an der Schreibmarke ein. */
async function insertGap() {
  const field = document.getElementById('gap-text') as HTMLTextAreaElement | null
  const start = field?.selectionStart ?? text.value.length
  const end = field?.selectionEnd ?? start
  const selection = text.value.slice(start, end)
  const word = selection.trim()
  const from = start + (selection.length - selection.trimStart().length)
  updateText(`${text.value.slice(0, from)}[${word}]${text.value.slice(from + word.length)}`)
  await nextTick()
  field?.focus()
  const cursor = from + word.length + (word ? 2 : 1)
  field?.setSelectionRange(cursor, cursor)
}
</script>

<template>
  <div>
    <v-textarea
      id="gap-text"
      :model-value="text"
      label="Lückentext"
      placeholder="Ein [Primärschlüssel] identifiziert jeden Datensatz eindeutig."
      hint="Was in eckigen Klammern steht, wird zur Lücke."
      persistent-hint
      persistent-placeholder
      variant="outlined"
      auto-grow
      rows="3"
      @update:model-value="updateText"
    />
    <v-btn
      variant="tonal"
      color="primary"
      prepend-icon="mdi-form-textbox"
      class="mt-3"
      @mousedown.prevent
      @click="insertGap"
    >
      Markiertes Wort als Lücke
    </v-btn>

    <v-switch
      :model-value="configuration.showBlanks"
      label="Antworten zur Auswahl anbieten"
      color="primary"
      hide-details
      class="mt-4"
      @update:model-value="update({ showBlanks: Boolean($event) })"
    />
    <p class="text-body-2 text-medium-emphasis mb-4">
      {{
        configuration.showBlanks
          ? 'Lernende wählen je Lücke aus einer Liste.'
          : 'Lernende tippen die Antwort selbst ein.'
      }}
    </p>

    <template v-if="configuration.showBlanks && gaps.length">
      <v-combobox
        v-for="gap in gaps"
        :key="gap.order"
        :model-value="gap.distractors ?? []"
        :label="`Falsche Antworten für „${gap.text || 'leere Lücke'}“`"
        hint="Nach jeder Antwort Enter drücken."
        variant="outlined"
        multiple
        chips
        closable-chips
        class="mb-2"
        @update:model-value="updateDistractors(gap.order, $event)"
      />
    </template>
  </div>
</template>
