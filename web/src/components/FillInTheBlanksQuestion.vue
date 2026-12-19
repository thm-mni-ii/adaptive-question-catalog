<script setup lang="ts">
import { computed } from 'vue'

interface TextPart {
  order: number
  text: string
  isBlank: boolean
  distractors?: string[]
}

interface QuestionConfiguration {
  showBlanks: boolean
  textParts: TextPart[]
}

const props = defineProps<{
  questionconfiguration: QuestionConfiguration
  blankStrings: string[]
}>()

const fillInTheBlanksAnswer = defineModel<{ [key: number]: string }>({ default: {} })

// Fisher-Yates, damit die korrekte Antwort nicht immer an derselben Position steht.
function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

const allBlankParts = computed(() =>
  props.questionconfiguration.textParts.filter((part) => part.isBlank)
)

// Ältere Aufgaben haben keine falschen Antworten je Lücke; dann stehen alle Lückentexte zur Wahl.
const possibleAnswersByOrder = computed(() => {
  const map = new Map<number, string[]>()
  for (const part of allBlankParts.value) {
    const options =
      props.blankStrings.length > 0
        ? props.blankStrings
        : part.distractors && part.distractors.length > 0
          ? shuffle([part.text, ...part.distractors])
          : allBlankParts.value.map((blank) => blank.text)
    map.set(part.order, options)
  }
  return map
})

const formattedText = computed(() => {
  return props.questionconfiguration.textParts.map((part) => {
    if (part.isBlank) {
      return {
        order: part.order,
        component: props.questionconfiguration.showBlanks ? 'select' : 'input',
        value: fillInTheBlanksAnswer.value?.[part.order] || '',
        options: possibleAnswersByOrder.value.get(part.order) ?? []
      }
    } else {
      return {
        order: part.order,
        component: 'text',
        value: part.text,
        options: [] as string[]
      }
    }
  })
})
</script>

<template>
  <div class="mt-4">
    <div class="text-container">
      <template v-for="part in formattedText" :key="part.order">
        <span v-if="part.component === 'text'">{{ part.value }}</span>
        <v-select
          v-else-if="part.component === 'select'"
          v-model="fillInTheBlanksAnswer[part.order]"
          :items="part.options"
          variant="outlined"
          density="compact"
          hide-details
          aria-label="Lücke"
          class="blank-input"
        />
        <v-text-field
          v-else-if="part.component === 'input'"
          v-model="fillInTheBlanksAnswer[part.order]"
          variant="outlined"
          density="compact"
          hide-details
          aria-label="Lücke"
          class="blank-input"
        />
      </template>
    </div>
  </div>
</template>

<style scoped>
.text-container {
  font-size: 1.0625rem;
  line-height: 3.2;
  white-space: pre-wrap;
}

.blank-input {
  display: inline-grid;
  width: 200px;
  max-width: 100%;
  margin: 0 6px;
  line-height: 1.5;
  vertical-align: middle;
}
</style>
