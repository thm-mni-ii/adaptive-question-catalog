import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useStudySessionStore } from '@/stores/studySessionStore'

/** Startet eine Übung oder setzt die offene fort und öffnet sie. */
export function useStartExercise() {
  const router = useRouter()
  const store = useStudySessionStore()
  const isStarting = ref(false)
  const startError = ref<string | null>(null)

  async function startExercise(courseId: string, restart = false): Promise<void> {
    if (isStarting.value) return
    isStarting.value = true
    startError.value = null
    try {
      const session = restart
        ? await store.restartCourseSession(courseId)
        : await store.startSession(courseId)
      if (!session) {
        startError.value = store.studyContentLoadError ?? 'Die Übung konnte nicht gestartet werden.'
        return
      }
      await router.push({ name: 'studySession', params: { courseId, sessionId: session.id } })
    } catch (error) {
      console.error('Übung konnte nicht gestartet werden.', error)
      startError.value = 'Die Übung konnte nicht gestartet werden.'
      await store.loadSavedSessions()
    } finally {
      isStarting.value = false
    }
  }

  return { isStarting, startError, startExercise }
}
