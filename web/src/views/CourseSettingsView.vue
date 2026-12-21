<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import axios from 'axios'
import DialogConfirm from '@/dialog/DialogConfirm.vue'
import {
  COMPLETION_PRESETS,
  type CompletionPreset,
  type CourseStudyConfiguration,
  type StudyAlgorithmConfig,
  type StudyAlgorithmOverrides
} from '@/model/StudyAlgorithmConfig'
import { getQuestionCompetencyIds } from '@/composables/qMatrix'
import studyConfigurationService from '@/services/studyConfiguration.service'
import { useCourseContentStore } from '@/stores/courseContentStore'

/**
 * Einstellungen eines Kurses. Oben stehen die beiden Entscheidungen, die fast alle
 * betreffen, mit ihrer Folge für diesen Kurs; alles Übrige ist eingeklappt.
 */
const route = useRoute()
const courseId = String(route.params.courseId)
const content = useCourseContentStore()

const configuration = ref<CourseStudyConfiguration | null>(null)
const form = ref<StudyAlgorithmConfig | null>(null)
const isCustomLength = ref(false)
const isLoading = ref(true)
const loadError = ref(false)
const isSaving = ref(false)
const dialogConfirm = ref<typeof DialogConfirm>()

const lengthOptions = [10, 20, 30, 50]
const thoroughnessOptions: { value: CompletionPreset; title: string; text: string }[] = [
  {
    value: 'short',
    title: 'Schnell',
    text: 'Mindestens 1 Aufgabe je Kompetenz. Gibt einen ersten Eindruck.'
  },
  {
    value: 'balanced',
    title: 'Ausgewogen',
    text: 'Mindestens 2 Aufgaben je Kompetenz. Passt für die meisten Kurse.'
  },
  {
    value: 'thorough',
    title: 'Gründlich',
    text: 'Mindestens 3 Aufgaben je Kompetenz. Am genauesten, dauert am längsten.'
  }
]
const competencyStrategyItems = [
  { title: 'Standard: Lücken zuerst', value: 'coverage-weighted' },
  { title: 'Informationsgewinn (experimentell)', value: 'expected-information-gain' }
]
const responseScoreModeItems = [
  { title: 'Anteilig', value: 'continuous' },
  { title: 'Nur richtig oder falsch', value: 'threshold' }
]

const wholeNumberRule = (min: number, max: number) => (value: unknown) =>
  (value !== '' &&
    Number.isInteger(Number(value)) &&
    Number(value) >= min &&
    Number(value) <= max) ||
  `Ganze Zahl von ${min} bis ${max}`
const thresholdRule = (value: unknown) =>
  (Number(value) >= 0.01 && Number(value) <= 1) || 'Wert von 0,01 bis 1'

const isDirty = computed(
  () =>
    !!form.value &&
    !!configuration.value &&
    JSON.stringify(form.value) !== JSON.stringify(configuration.value.effectiveConfig)
)
const hasOverrides = computed(() =>
  Object.values(configuration.value?.overrides ?? {}).some(
    (group) => Object.keys(group ?? {}).length > 0
  )
)
const isExperimental = computed(
  () => form.value?.selection.competencyStrategy === 'expected-information-gain'
)

const lengthChoice = computed({
  get: () => {
    const value = form.value?.session.maxQuestionsPerSession ?? 0
    return isCustomLength.value || !lengthOptions.includes(value) ? 'custom' : value
  },
  set: (choice: number | 'custom') => {
    isCustomLength.value = choice === 'custom'
    if (form.value && choice !== 'custom') form.value.session.maxQuestionsPerSession = choice
  }
})

const thoroughness = computed({
  get: (): CompletionPreset | 'custom' => {
    const completion = form.value?.completion
    return (
      (Object.keys(COMPLETION_PRESETS) as CompletionPreset[]).find(
        (preset) =>
          COMPLETION_PRESETS[preset].minEvidencePerCompetency ===
            completion?.minEvidencePerCompetency &&
          COMPLETION_PRESETS[preset].maxUncertainty === completion?.maxUncertainty
      ) ?? 'custom'
    )
  },
  set: (preset) => {
    if (form.value && preset !== 'custom') form.value.completion = { ...COMPLETION_PRESETS[preset] }
  }
})

const responseScoreMode = computed({
  get: () => (form.value?.selection.responseScoreThreshold == null ? 'continuous' : 'threshold'),
  set: (mode: 'continuous' | 'threshold') => {
    if (!form.value) return
    form.value.selection.responseScoreThreshold =
      mode === 'continuous' ? null : (form.value.selection.responseScoreThreshold ?? 0.5)
  }
})

const isFormValid = computed(() => {
  if (!form.value) return false
  const { session, selection, completion } = form.value
  return (
    wholeNumberRule(1, 200)(session.maxQuestionsPerSession) === true &&
    wholeNumberRule(1, 20)(selection.stickinessQuestions) === true &&
    wholeNumberRule(0, 100)(selection.recentQuestionWindow) === true &&
    wholeNumberRule(1, 10)(completion.minEvidencePerCompetency) === true &&
    (selection.responseScoreThreshold === null ||
      thresholdRule(selection.responseScoreThreshold) === true)
  )
})

/** Was die Auswahl für eine Übung in genau diesem Kurs bedeutet. */
const consequence = computed(() => {
  if (!form.value || !isFormValid.value || !content.isLoaded) return ''
  const { singleRequiredItemsOnly } = form.value.selection
  const practised = new Set(
    content.questions
      .filter((question) => !question.excludeFromAlgorithm)
      .map(getQuestionCompetencyIds)
      .filter((ids) => !singleRequiredItemsOnly || ids.length === 1)
      .flat()
  ).size
  const max = Number(form.value.session.maxQuestionsPerSession)
  if (practised === 0) return 'In diesem Kurs gibt es noch keine Aufgaben zum Üben.'
  const needed = practised * Number(form.value.completion.minEvidencePerCompetency)
  const competencies = `${practised} ${practised === 1 ? 'Kompetenz' : 'Kompetenzen'} mit Aufgaben`
  return needed > max
    ? `Dieser Kurs hat ${competencies}. Um alle zu prüfen, wären etwa ${needed} Antworten nötig. Eine Übung endet deshalb meist nach ${max} Aufgaben und prüft nur einen Teil.`
    : `Dieser Kurs hat ${competencies}. Eine Übung dauert etwa ${needed} bis ${max} Aufgaben.`
})

function onCompetencyStrategyChanged(strategy: string) {
  if (!form.value || strategy !== 'expected-information-gain') return
  form.value.selection.responseScoreThreshold ??= 0.5
  form.value.selection.singleRequiredItemsOnly = true
}

function setConfiguration(value: CourseStudyConfiguration) {
  configuration.value = value
  discard()
}

function discard() {
  if (!configuration.value) return
  form.value = JSON.parse(JSON.stringify(configuration.value.effectiveConfig))
  isCustomLength.value = false
}

/** Speichert nur, was vom Standard abweicht, damit spätere neue Standardwerte wirken. */
function buildOverrides(
  value: StudyAlgorithmConfig,
  defaults: StudyAlgorithmConfig
): StudyAlgorithmOverrides {
  const overrides: StudyAlgorithmOverrides = {}

  if (value.session.maxQuestionsPerSession !== defaults.session.maxQuestionsPerSession) {
    overrides.session = {
      maxQuestionsPerSession: value.session.maxQuestionsPerSession
    }
  }
  if (
    value.completion.minEvidencePerCompetency !== defaults.completion.minEvidencePerCompetency ||
    value.completion.maxUncertainty !== defaults.completion.maxUncertainty
  ) {
    overrides.completion = { ...value.completion }
  }

  const selection: Partial<StudyAlgorithmConfig['selection']> = {}
  if (value.selection.stickinessQuestions !== defaults.selection.stickinessQuestions) {
    selection.stickinessQuestions = value.selection.stickinessQuestions
  }
  if (value.selection.difficultyWindow !== defaults.selection.difficultyWindow) {
    selection.difficultyWindow = value.selection.difficultyWindow
  }
  if (value.selection.recentQuestionWindow !== defaults.selection.recentQuestionWindow) {
    selection.recentQuestionWindow = value.selection.recentQuestionWindow
  }
  if (value.selection.competencyStrategy !== defaults.selection.competencyStrategy) {
    selection.competencyStrategy = value.selection.competencyStrategy
  }
  if (value.selection.responseScoreThreshold !== defaults.selection.responseScoreThreshold) {
    selection.responseScoreThreshold = value.selection.responseScoreThreshold
  }
  if (value.selection.singleRequiredItemsOnly !== defaults.selection.singleRequiredItemsOnly) {
    selection.singleRequiredItemsOnly = value.selection.singleRequiredItemsOnly
  }
  if (Object.keys(selection).length > 0) {
    overrides.selection = selection
  }

  return overrides
}

async function loadConfiguration() {
  isLoading.value = true
  loadError.value = false
  try {
    setConfiguration(await studyConfigurationService.get(courseId))
  } catch (error) {
    console.error('Kurskonfiguration konnte nicht geladen werden.', error)
    loadError.value = true
  } finally {
    isLoading.value = false
  }
}

async function store(
  request: () => Promise<CourseStudyConfiguration>,
  success: string,
  failure: string
) {
  isSaving.value = true
  try {
    setConfiguration(await request())
    content.showMessage(success, 'success')
  } catch (error) {
    console.error(failure, error)
    content.showMessage(
      axios.isAxiosError(error) && error.response?.status === 409
        ? 'Die Einstellungen wurden zwischenzeitlich geändert. Bitte die Seite neu laden und erneut versuchen.'
        : failure,
      'error'
    )
  } finally {
    isSaving.value = false
  }
}

async function saveConfiguration() {
  const current = configuration.value
  const value = form.value
  if (!current || !value || !isFormValid.value || isSaving.value) return
  await store(
    () =>
      studyConfigurationService.update(
        courseId,
        current.revision,
        buildOverrides(value, current.defaults)
      ),
    'Gespeichert. Gilt für neu begonnene Übungen.',
    'Die Einstellungen konnten nicht gespeichert werden.'
  )
}

async function resetConfiguration() {
  const current = configuration.value
  if (!current) return
  const confirmed = await dialogConfirm.value?.openDialog(
    'Auf Standard zurücksetzen?',
    'Alle eigenen Einstellungen dieses Kurses gehen verloren. Laufende Übungen bleiben unverändert.',
    'Zurücksetzen'
  )
  if (!confirmed) return
  await store(
    () => studyConfigurationService.reset(courseId, current.revision),
    'Standardeinstellungen wiederhergestellt.',
    'Die Einstellungen konnten nicht zurückgesetzt werden.'
  )
}

onBeforeRouteLeave(
  async () =>
    !isDirty.value ||
    ((await dialogConfirm.value?.openDialog(
      'Änderungen verwerfen?',
      'Die Einstellungen sind noch nicht gespeichert.',
      'Verwerfen'
    )) ??
      true)
)
onMounted(loadConfiguration)
</script>

<template>
  <v-container class="page py-6">
    <DialogConfirm ref="dialogConfirm" />

    <v-skeleton-loader v-if="isLoading" type="article, article" />
    <v-alert v-else-if="loadError" type="error" variant="tonal">
      Die Einstellungen konnten nicht geladen werden.
      <template #append>
        <v-btn variant="text" @click="loadConfiguration">Erneut laden</v-btn>
      </template>
    </v-alert>

    <v-form v-else-if="form" @submit.prevent="saveConfiguration">
      <v-card flat border rounded="lg" class="pa-6">
        <div v-if="consequence" class="consequence mb-6" aria-live="polite">
          <v-icon icon="mdi-information-outline" color="primary" size="22" />
          <p class="text-body-1 mb-0">{{ consequence }}</p>
        </div>

        <fieldset>
          <legend class="text-h6 font-weight-bold">Wie lang darf eine Übung sein?</legend>
          <p class="text-body-1 text-medium-emphasis mb-3">
            Höchstens so viele Aufgaben werden nacheinander gestellt.
          </p>
          <div class="d-flex flex-wrap align-center ga-2">
            <label v-for="option in lengthOptions" :key="option" class="choice choice--pill">
              <input v-model="lengthChoice" type="radio" name="length" :value="option" />
              {{ option }}
            </label>
            <label class="choice choice--pill">
              <input v-model="lengthChoice" type="radio" name="length" value="custom" />
              Andere
            </label>
            <v-text-field
              v-if="lengthChoice === 'custom'"
              v-model.number="form.session.maxQuestionsPerSession"
              type="number"
              min="1"
              max="200"
              aria-label="Aufgaben pro Übung"
              suffix="Aufgaben"
              variant="outlined"
              density="compact"
              hide-details="auto"
              class="number"
              :rules="[wholeNumberRule(1, 200)]"
            />
          </div>
        </fieldset>

        <v-divider class="my-6" />

        <fieldset>
          <legend class="text-h6 font-weight-bold">
            Wie genau soll der Lernstand bestimmt werden?
          </legend>
          <p class="text-body-1 text-medium-emphasis mb-3">
            Sind alle Kompetenzen sicher genug eingeschätzt, endet die Übung auch früher.
          </p>
          <div class="choices">
            <label v-for="option in thoroughnessOptions" :key="option.value" class="choice">
              <input v-model="thoroughness" type="radio" name="thoroughness" :value="option.value" />
              <span class="d-block font-weight-bold mb-1">{{ option.title }}</span>
              <span class="d-block text-body-2">{{ option.text }}</span>
            </label>
          </div>
          <p v-if="thoroughness === 'custom'" class="text-body-2 mt-3 mb-0">
            Zurzeit gelten eigene Werte aus den erweiterten Einstellungen.
          </p>
        </fieldset>
      </v-card>

      <v-expansion-panels class="mt-4">
        <v-expansion-panel elevation="0" class="advanced">
          <v-expansion-panel-title>
            <div>
              <div class="text-subtitle-1 font-weight-bold">Erweiterte Einstellungen</div>
              <div class="text-body-2 text-medium-emphasis mt-1">
                Reihenfolge der Aufgaben, eigene Genauigkeit und Auswahlverfahren
              </div>
            </div>
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <h3 class="text-subtitle-1 font-weight-bold">Reihenfolge der Aufgaben</h3>
            <div class="setting">
              <div>
                <div class="font-weight-medium">Aufgaben am Stück</div>
                <p>So viele Aufgaben folgen aufeinander, bevor die Kompetenz wechselt.</p>
              </div>
              <v-text-field
                v-model.number="form.selection.stickinessQuestions"
                type="number"
                min="1"
                max="20"
                aria-label="Aufgaben am Stück"
                variant="outlined"
                density="compact"
                hide-details="auto"
                :rules="[wholeNumberRule(1, 20)]"
              />
            </div>
            <div class="setting">
              <div>
                <div class="font-weight-medium">Abstand bis zur Wiederholung</div>
                <p>So viele andere Aufgaben kommen dran, bevor sich eine wiederholen darf.</p>
              </div>
              <v-text-field
                v-model.number="form.selection.recentQuestionWindow"
                type="number"
                min="0"
                max="100"
                aria-label="Abstand bis zur Wiederholung"
                variant="outlined"
                density="compact"
                hide-details="auto"
                :rules="[wholeNumberRule(0, 100)]"
              />
            </div>
            <div class="setting">
              <div>
                <div class="font-weight-medium">Spielraum bei der Schwierigkeit</div>
                <p>
                  Wie weit eine Aufgabe leichter oder schwerer sein darf als der geschätzte
                  Lernstand. Zurzeit ± {{ Math.round(form.selection.difficultyWindow * 100) }} %.
                </p>
              </div>
              <v-slider
                v-model="form.selection.difficultyWindow"
                :min="0.05"
                :max="0.5"
                :step="0.05"
                aria-label="Spielraum bei der Schwierigkeit"
                color="primary"
                hide-details
              />
            </div>

            <h3 class="text-subtitle-1 font-weight-bold mt-8">Genauigkeit selbst festlegen</h3>
            <div class="setting">
              <div>
                <div class="font-weight-medium">Aufgaben je Kompetenz</div>
                <p>So viele müssen mindestens beantwortet sein.</p>
              </div>
              <v-text-field
                v-model.number="form.completion.minEvidencePerCompetency"
                type="number"
                min="1"
                max="10"
                aria-label="Aufgaben je Kompetenz"
                variant="outlined"
                density="compact"
                hide-details="auto"
                :rules="[wholeNumberRule(1, 10)]"
              />
            </div>
            <div class="setting">
              <div>
                <div class="font-weight-medium">Erlaubte Unsicherheit</div>
                <p>
                  Je niedriger, desto sicherer die Einschätzung und desto mehr Aufgaben. Zurzeit
                  {{ Math.round(form.completion.maxUncertainty * 100) }} %.
                </p>
              </div>
              <v-slider
                v-model="form.completion.maxUncertainty"
                :min="0.1"
                :max="0.95"
                :step="0.05"
                aria-label="Erlaubte Unsicherheit"
                color="primary"
                hide-details
              />
            </div>

            <h3 class="text-subtitle-1 font-weight-bold mt-8">Verfahren für Forschung und Vergleich</h3>
            <div class="setting">
              <div>
                <div class="font-weight-medium">Auswahl der nächsten Kompetenz</div>
                <p>
                  Standard bevorzugt selten geprüfte Kompetenzen und niedrige Lernstände. Die
                  experimentelle Methode wählt, was am meisten über den Lernstand verrät.
                </p>
              </div>
              <v-select
                v-model="form.selection.competencyStrategy"
                :items="competencyStrategyItems"
                aria-label="Auswahl der nächsten Kompetenz"
                variant="outlined"
                density="compact"
                hide-details
                @update:model-value="onCompetencyStrategyChanged"
              />
            </div>
            <div class="setting">
              <div>
                <div class="font-weight-medium">Teilweise richtige Antworten</div>
                <p>
                  „Anteilig“ zählt jeden richtigen Teil.
                  <template v-if="isExperimental">
                    Die experimentelle Methode braucht „Nur richtig oder falsch“.
                  </template>
                </p>
              </div>
              <v-select
                v-model="responseScoreMode"
                :items="responseScoreModeItems"
                :disabled="isExperimental"
                aria-label="Teilweise richtige Antworten"
                variant="outlined"
                density="compact"
                hide-details
              />
            </div>
            <div v-if="form.selection.responseScoreThreshold !== null" class="setting">
              <div>
                <div class="font-weight-medium">Als richtig gewertet ab</div>
                <p>1 heißt vollständig richtig, 0,5 heißt zur Hälfte richtig.</p>
              </div>
              <v-text-field
                v-model.number="form.selection.responseScoreThreshold"
                type="number"
                min="0.01"
                max="1"
                step="0.01"
                aria-label="Als richtig gewertet ab"
                variant="outlined"
                density="compact"
                hide-details="auto"
                :rules="[thresholdRule]"
              />
            </div>
            <div class="setting">
              <div>
                <div class="font-weight-medium">Nur Aufgaben mit genau einer Kompetenz</div>
                <p>
                  Aufgaben zu mehreren Kompetenzen kommen dann nicht vor.
                  <template v-if="isExperimental">
                    Für die experimentelle Methode ist das Pflicht.
                  </template>
                </p>
              </div>
              <v-switch
                v-model="form.selection.singleRequiredItemsOnly"
                :disabled="isExperimental"
                aria-label="Nur Aufgaben mit genau einer Kompetenz"
                color="primary"
                hide-details
              />
            </div>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>

      <v-btn
        v-if="hasOverrides && !isDirty"
        variant="text"
        prepend-icon="mdi-restore"
        class="mt-4"
        :loading="isSaving"
        @click="resetConfiguration"
      >
        Auf Standard zurücksetzen
      </v-btn>

      <div v-if="isDirty" class="actions">
        <span class="text-body-1 flex-grow-1">
          {{ isFormValid ? 'Nicht gespeicherte Änderungen' : 'Ein Wert ist noch nicht gültig' }}
        </span>
        <v-btn variant="text" :disabled="isSaving" @click="discard">Verwerfen</v-btn>
        <v-btn
          type="submit"
          color="primary"
          variant="flat"
          :loading="isSaving"
          :disabled="!isFormValid"
        >
          Speichern
        </v-btn>
      </div>
    </v-form>
  </v-container>
</template>

<style scoped>
.page {
  max-width: 1200px;
}

fieldset {
  border: 0;
  min-width: 0;
}

.choices {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
}

.choice {
  position: relative;
  padding: 16px;
  border: 1px solid rgb(var(--v-theme-app-border-strong));
  border-radius: 10px;
  cursor: pointer;
}

.choice--pill {
  min-width: 56px;
  padding: 8px 16px;
  border-radius: 8px;
  text-align: center;
}

/* Die Karte selbst ist der Schalter; das Eingabefeld bleibt für Tastatur und Vorlesen da. */
.choice input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.choice:hover {
  background: rgba(var(--v-theme-primary), 0.05);
}

.choice:has(input:checked) {
  border-color: rgb(var(--v-theme-primary));
  box-shadow: inset 0 0 0 1px rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.08);
  color: rgb(var(--v-theme-primary-dark));
}

.choice:has(input:focus-visible) {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.number {
  flex: 0 0 170px;
}

.consequence {
  display: flex;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 10px;
  background: rgb(var(--v-theme-app-surface-muted));
}

.advanced {
  border: 1px solid rgb(var(--v-theme-app-border));
}

.setting {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 260px;
  align-items: center;
  gap: 8px 24px;
  padding: 14px 0;
  border-bottom: 1px solid rgb(var(--v-theme-app-border));
}

.setting p {
  margin: 2px 0 0;
  font-size: 0.875rem;
  color: rgb(var(--v-theme-app-text-secondary));
}

.actions {
  position: sticky;
  bottom: 12px;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding: 12px 16px;
  border: 1px solid rgb(var(--v-theme-app-border-strong));
  border-radius: 10px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.14);
}

@media (max-width: 600px) {
  .setting {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
