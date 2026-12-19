<script setup lang="ts">
import { ref } from 'vue'
import type Question from '@/model/Question'
import EditQuestion from '@/components/EditQuestion.vue'

const isOpen = ref(false)
const question = ref<Question | undefined>()
const editor = ref<InstanceType<typeof EditQuestion>>()
let resolvePromise: ((result: Question | false) => void) | undefined

const openDialog = (editQuestion?: Question): Promise<Question | false> => {
  question.value = editQuestion
  isOpen.value = true
  return new Promise((resolve) => {
    resolvePromise = resolve
  })
}

const close = (result: Question | false) => {
  isOpen.value = false
  resolvePromise?.(result)
}

const cancel = async () => {
  if (await editor.value?.confirmDiscard()) close(false)
}

defineExpose({ openDialog })
</script>

<template>
  <!-- Nicht durch Klick daneben schließbar, damit keine Eingaben verloren gehen. -->
  <v-dialog v-model="isOpen" persistent scrollable max-width="960">
    <div class="overflow-y-auto">
      <EditQuestion
        ref="editor"
        :input-question="question"
        :is-new="!question"
        @cancel="cancel"
        @update="close"
      />
    </div>
  </v-dialog>
</template>
