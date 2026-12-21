<script setup lang="ts">
import { ref, computed, nextTick, onMounted } from 'vue'
import type { Competency, CompetencyPrerequisite } from '@/model/types'
import competencyService from '@/services/competency.service'
import { apiErrorMessage } from '@/services/apiErrorMessage'
import DialogConfirm from '@/dialog/DialogConfirm.vue'

const editCompetencyDialog = ref(false)
const dialogConfirm = ref<typeof DialogConfirm>()

const isNew = ref<boolean>(true)
const competencyId = ref<string | undefined>(undefined)

const allowDelete = ref(true)
const isSaving = ref(false)
const wasSubmitted = ref(false)
const nameField = ref<{ focus: () => void }>()
/** Zuletzt mit „Anlegen und weitere“ gespeicherte Kompetenz. */
const lastCreated = ref<Competency>()

const competency = ref<Omit<Competency, 'id'>>({
  name: '',
  description: '',
  parentId: null,
  prerequisites: []
})

const allCompetencies = ref<Competency[]>([])

const snackbar = ref({
  show: false,
  text: '',
  color: 'red',
  timeout: 5000
})

const openSnackbar = (text: string, color = 'red') => {
  snackbar.value.text = text
  snackbar.value.color = color
  snackbar.value.show = true
}

/** Unterkompetenzen sind weder als Obergruppe noch als Voraussetzung wählbar, sonst entstünden Kreise. */
const descendantIds = (rootId: string): Set<string> => {
  const result = new Set<string>()
  const visit = (parentId: string) => {
    for (const candidate of allCompetencies.value) {
      if (candidate.parentId === parentId && !result.has(candidate.id)) {
        result.add(candidate.id)
        visit(candidate.id)
      }
    }
  }
  visit(rootId)
  return result
}

const excludedIds = computed(() => {
  if (isNew.value || !competencyId.value) {
    return new Set<string>()
  }
  return new Set([competencyId.value, ...descendantIds(competencyId.value)])
})

const orderedCompetencies = computed(() => {
  const byParent = new Map<string | null, Competency[]>()
  for (const item of allCompetencies.value) {
    const parentId = item.parentId ?? null
    if (!byParent.has(parentId)) {
      byParent.set(parentId, [])
    }
    byParent.get(parentId)!.push(item)
  }
  for (const siblings of byParent.values()) {
    siblings.sort((a, b) => a.name.localeCompare(b.name))
  }

  const result: { competency: Competency; depth: number }[] = []
  const visit = (parentId: string | null, depth: number) => {
    for (const item of byParent.get(parentId) ?? []) {
      if (!excludedIds.value.has(item.id)) {
        result.push({ competency: item, depth })
      }
      visit(item.id, depth + 1)
    }
  }
  visit(null, 0)
  return result
})

const prerequisites = computed<CompetencyPrerequisite[]>({
  get: () => competency.value.prerequisites ?? [],
  set: (value) => {
    competency.value.prerequisites = value
  }
})

const prerequisiteCompetencyIds = computed<string[]>({
  get: () => prerequisites.value.map((p) => p.competencyId),
  set: (newIds) => {
    const existingById = new Map(prerequisites.value.map((p) => [p.competencyId, p]))
    prerequisites.value = newIds.map(
      (id) => existingById.get(id) ?? { competencyId: id, minimumMastery: 0.7 }
    )
  }
})

const competencyName = (id: string) => allCompetencies.value.find((c) => c.id === id)?.name ?? id

const updateMinimumMastery = (competencyIdToUpdate: string, value: number) => {
  prerequisites.value = prerequisites.value.map((p) =>
    p.competencyId === competencyIdToUpdate ? { ...p, minimumMastery: value } : p
  )
}

const loadCompetencies = async () => {
  try {
    const res = await competencyService.getAllCompetencies()
    allCompetencies.value = res.data
  } catch (error) {
    console.error('Fehler beim Laden der Competencies:', error)
  }
}

const nameValidationError = computed(() =>
  competency.value.name.trim().length === 0 ? 'Der Name fehlt.' : ''
)

const resolvePromise = ref<Function | undefined>(undefined)

const openDialog = (
  editCompetency?: Competency,
  options?: {
    presetParentId?: string | null
    courseIds?: string[]
    allowDelete?: boolean
  }
) => {
  wasSubmitted.value = false
  lastCreated.value = undefined
  allowDelete.value = options?.allowDelete ?? true

  loadCompetencies()

  if (editCompetency) {
    const { id, ...rest } = editCompetency
    competencyId.value = id
    competency.value = { ...rest, prerequisites: [...(rest.prerequisites ?? [])] }
    isNew.value = false
  } else {
    competencyId.value = undefined
    competency.value = {
      name: '',
      description: '',
      courseIds: options?.courseIds,
      parentId: options?.presetParentId ?? null,
      prerequisites: []
    }
    isNew.value = true
  }

  editCompetencyDialog.value = true

  return new Promise((resolve) => {
    resolvePromise.value = resolve
  })
}

const _confirm = (result: Competency | boolean = true) => {
  editCompetencyDialog.value = false
  resolvePromise.value && resolvePromise.value(result)
}

const _cancel = () => {
  editCompetencyDialog.value = false
  // Bereits Gespeichertes muss auch nach „Abbrechen“ in der Übersicht erscheinen.
  resolvePromise.value && resolvePromise.value(lastCreated.value ?? false)
}

const createCompetency = async (createNext: boolean) => {
  isSaving.value = true
  try {
    const { data } = await competencyService.createCompetency({
      ...competency.value,
      name: competency.value.name.trim()
    })
    if (!createNext) return _confirm(data)
    lastCreated.value = data
    allCompetencies.value = [...allCompetencies.value, data]
    competency.value = { ...competency.value, name: '', description: '', prerequisites: [] }
    wasSubmitted.value = false
    openSnackbar(`„${data.name}“ angelegt.`, 'success')
    await nextTick()
    nameField.value?.focus()
  } catch (error) {
    console.error(error)
    openSnackbar('Fehler beim Anlegen der Kompetenz: ' + apiErrorMessage(error))
  } finally {
    isSaving.value = false
  }
}

const updateCompetency = () => {
  if (!competencyId.value) {
    return
  }

  isSaving.value = true
  competencyService
    .updateCompetency(competencyId.value, competency.value)
    .then((res) => {
      _confirm(res.data)
    })
    .catch((error) => {
      console.error(error)
      openSnackbar('Fehler beim Aktualisieren der Kompetenz: ' + apiErrorMessage(error))
    })
    .finally(() => {
      isSaving.value = false
    })
}

const handleSubmit = (createNext = false) => {
  wasSubmitted.value = true
  if (nameValidationError.value || isSaving.value) {
    return
  }
  if (isNew.value) {
    void createCompetency(createNext)
  } else {
    updateCompetency()
  }
}

const deleteCompetency = async () => {
  if (!competencyId.value || !dialogConfirm.value) {
    return
  }
  const confirmed = await dialogConfirm.value.openDialog(
    'Kompetenz löschen',
    `Kompetenz "${competency.value.name}" wirklich löschen?`,
    'Löschen'
  )
  if (!confirmed) {
    return
  }
  competencyService
    .deleteCompetency(competencyId.value)
    .then(() => {
      _confirm()
    })
    .catch((error) => {
      console.error(error)
      openSnackbar('Fehler beim Löschen der Kompetenz: ' + apiErrorMessage(error))
    })
}

onMounted(() => {
  loadCompetencies()
})

defineExpose({
  openDialog
})
</script>

<template>
  <v-snackbar
    v-model="snackbar.show"
    :timeout="snackbar.timeout"
    :color="snackbar.color"
    multi-line
  >
    {{ snackbar.text }}

    <template #actions>
      <v-btn color="gray" variant="text" @click="snackbar.show = false"> Schließen </v-btn>
    </template>
  </v-snackbar>

  <DialogConfirm ref="dialogConfirm" />

  <!-- Ein Klick daneben soll keine Eingaben verwerfen. -->
  <v-dialog
    :model-value="editCompetencyDialog"
    :persistent="!!competency.name.trim()"
    max-width="640"
    scrollable
    @update:model-value="!$event && _cancel()"
  >
    <v-card rounded="lg">
      <v-card-title class="d-flex align-center pl-6 pr-3 pt-4">
        {{
          !isNew
            ? 'Kompetenz bearbeiten'
            : competency.parentId
              ? 'Neue Unterkompetenz'
              : 'Neue Kompetenz'
        }}
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" aria-label="Schließen" @click="_cancel" />
      </v-card-title>

      <v-card-text class="px-6 pt-2">
        <v-form id="competency-form" @submit.prevent="handleSubmit()">
          <v-text-field
            ref="nameField"
            v-model="competency.name"
            label="Name"
            placeholder="Was sollen Lernende können?"
            variant="outlined"
            autofocus
            :error-messages="wasSubmitted && nameValidationError ? [nameValidationError] : []"
            class="mb-2"
          />

          <v-textarea
            v-model="competency.description"
            label="Beschreibung (optional)"
            variant="outlined"
            auto-grow
            rows="2"
            class="mb-2"
          />

          <v-select
            v-model="competency.parentId"
            :items="orderedCompetencies"
            item-title="competency.name"
            item-value="competency.id"
            item-color="primary"
            label="Übergeordnete Kompetenz (optional)"
            variant="outlined"
            clearable
          >
            <template #item="{ props: itemProps, item }">
              <v-list-item
                v-bind="itemProps"
                :title="undefined"
                :style="{ paddingLeft: `${16 + (item.raw?.depth ?? 0) * 20}px` }"
              >
                <template v-if="(item.raw?.depth ?? 0) > 0" #prepend>
                  <v-icon size="16" color="grey-darken-1">mdi-subdirectory-arrow-right</v-icon>
                </template>
                {{ item.raw?.competency?.name ?? competencyName(item.value) }}
              </v-list-item>
            </template>
          </v-select>

          <v-select
            v-model="prerequisiteCompetencyIds"
            :items="orderedCompetencies"
            item-title="competency.name"
            item-color="primary"
            item-value="competency.id"
            label="Voraussetzungen (optional)"
            hint="Kompetenzen, die vorher sitzen sollten."
            persistent-hint
            variant="outlined"
            chips
            clearable
            closable-chips
            multiple
          >
            <template #item="{ props: itemProps, item }">
              <v-list-item
                v-bind="itemProps"
                :title="undefined"
                :style="{ paddingLeft: `${16 + (item.raw?.depth ?? 0) * 20}px` }"
              >
                <template v-if="(item.raw?.depth ?? 0) > 0" #prepend>
                  <v-icon size="16" color="grey-darken-1">mdi-subdirectory-arrow-right</v-icon>
                </template>
                {{ item.raw?.competency?.name ?? competencyName(item.value) }}
              </v-list-item>
            </template>
          </v-select>

          <div v-if="prerequisites.length > 0" class="mb-2">
            <div class="text-caption mb-1">Mindest-Kompetenzniveau je Voraussetzung</div>
            <div
              v-for="prerequisite in prerequisites"
              :key="prerequisite.competencyId"
              class="d-flex align-center mb-2"
            >
              <span class="text-body-2 flex-shrink-0" style="width: 160px">
                {{ competencyName(prerequisite.competencyId) }}
              </span>
              <v-slider
                :model-value="prerequisite.minimumMastery"
                :min="0"
                :max="1"
                step="0.05"
                thumb-label
                color="primary"
                hide-details
                class="ml-2"
                @update:model-value="updateMinimumMastery(prerequisite.competencyId, $event)"
              ></v-slider>
            </div>
          </div>
        </v-form>
      </v-card-text>

      <v-card-actions class="flex-wrap ga-2 px-6 pb-5">
        <v-btn
          v-if="!isNew && allowDelete"
          color="error"
          variant="text"
          @click="deleteCompetency"
        >
          Löschen
        </v-btn>
        <v-spacer />
        <v-btn variant="text" :disabled="isSaving" @click="_cancel">
          {{ lastCreated ? 'Fertig' : 'Abbrechen' }}
        </v-btn>
        <v-btn
          v-if="isNew"
          variant="tonal"
          color="primary"
          :disabled="isSaving"
          @click="handleSubmit(true)"
        >
          Anlegen und weitere
        </v-btn>
        <v-btn
          type="submit"
          form="competency-form"
          variant="flat"
          color="primary"
          :loading="isSaving"
        >
          {{ isNew ? 'Anlegen' : 'Speichern' }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
