import authService from '@/services/auth/auth.service'
import { isEmbedded, startFbsBridge, requestFbsToken, reportFbsRoute, fbsTargetPath, fbsConnectionError } from '@/services/auth/fbsBridge'
import { isFeedbacksystemCallback, completeFeedbacksystemSignIn, renewFeedbacksystemToken } from '@/services/auth/fbsOidc'
import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import { useAuthStore } from '@/stores/authStore'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/login', component: () => import('../components/auth/FeedbacksystemLogin.vue') },
    { path: '/oauth2/callback', component: () => import('../components/auth/FeedbacksystemLogin.vue') },
    {
      path: '/',
      name: 'home',
      component: HomeView
    },
    {
      path: '/pool',
      name: 'questionPool',
      component: () => import('../views/QuestionOverviewView.vue'),
      meta: { requiresEditor: true }
    },
    {
      path: '/courses/:courseId',
      component: () => import('../views/CourseWorkspaceView.vue'),
      children: [
        {
          path: '',
          name: 'studyCourse',
          component: () => import('../views/StudyCourseView.vue')
        },
        {
          path: 'competencies',
          name: 'courseCompetencies',
          component: () => import('../views/StudyCourseView.vue'),
          // Keine eigene Seite mehr: Kompetenzen stehen bei den Inhalten des Kurses.
          beforeEnter: (to) => ({
            name: useAuthStore().canEdit ? 'courseQuestions' : 'studyCourse',
            params: to.params,
            query: to.query
          })
        },
        {
          path: 'questions',
          name: 'courseQuestions',
          component: () => import('../views/CourseQuestionsView.vue'),
          meta: { requiresEditor: true }
        },
        {
          path: 'questions/new',
          name: 'questionCreate',
          component: () => import('../views/CourseQuestionEditorView.vue'),
          meta: { requiresEditor: true }
        },
        {
          path: 'questions/:questionId',
          name: 'questionEdit',
          component: () => import('../views/CourseQuestionEditorView.vue'),
          meta: { requiresEditor: true }
        },
        {
          path: 'settings',
          name: 'courseSettings',
          component: () => import('../views/CourseSettingsView.vue'),
          meta: { requiresEditor: true }
        },
        {
          path: 'session/:sessionId',
          name: 'studySession',
          component: () => import('../views/StudySessionView.vue')
        }
      ]
    }
  ]
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (!isEmbedded && isFeedbacksystemCallback()) return await completeFeedbacksystemSignIn()
  if (to.path === '/login') return true
  let valid = false
  try {
    if (isEmbedded) {
      fbsTargetPath.value = to.fullPath
      if (!(await startFbsBridge())) return { path: '/login', query: { returnTo: to.fullPath } }
    }
    if (auth.token) {
      valid = (await authService.validateToken()).data === true
      if (!valid && (await (isEmbedded ? requestFbsToken() : renewFeedbacksystemToken()))) valid = (await authService.validateToken()).data === true
    }
  } catch { fbsConnectionError.value = 'Die Anmeldung konnte nicht geprüft werden. Bitte API-Verbindung und FBS-Konfiguration prüfen.' }
  if (!valid) {
    auth.clearToken()
    return { path: '/login', query: { returnTo: to.fullPath } }
  }
  if (to.meta.requiresEditor && !auth.canEdit) return { name: 'home', query: { forbidden: '1' } }
  return true
})
router.afterEach((to, _from, failure) => {
  if (!failure) reportFbsRoute(to.path)
})
export default router
