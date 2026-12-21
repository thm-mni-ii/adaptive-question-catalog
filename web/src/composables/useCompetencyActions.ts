import type { Ref } from 'vue'
import type { Competency, Question } from '@/model/types'
import { getQuestionCompetencyIds } from '@/composables/qMatrix'
import { apiErrorMessage } from '@/services/apiErrorMessage'
import { useCourseContentStore } from '@/stores/courseContentStore'

type Dialog = Ref<{ openDialog: (...args: any[]) => Promise<any> } | any>

export function useCompetencyActions(dialogs: { confirm: Dialog; edit: Dialog; link: Dialog }) {
  const content = useCourseContentStore()

  function showError(text: string, error: unknown) {
    console.error(text, error)
    content.showMessage(`${text} ${apiErrorMessage(error)}`, 'error')
  }

  async function editCompetency(
    competency?: Competency,
    presetParentId?: string
  ): Promise<Competency | undefined> {
    const result = await dialogs.edit.value?.openDialog(competency, {
      presetParentId,
      courseIds: competency ? undefined : [content.courseId],
      allowDelete: false
    })
    if (!result) return
    await content.load(content.courseId)
    content.showMessage(competency ? 'Änderungen gespeichert.' : 'Kompetenz angelegt.')
    return result === true ? undefined : result
  }

  async function removeCompetency(competency: Competency) {
    const subtree = new Set(content.subtreeIds(competency.id))
    const affectedQuestions = content.questions.filter((question) =>
      getQuestionCompetencyIds(question).some((id) => subtree.has(id))
    ).length
    const details = [
      subtree.size > 1 ? `Dazu gehören ${subtree.size - 1} weitere Kompetenzen darunter.` : '',
      affectedQuestions
        ? `${affectedQuestions} zugeordnete Aufgaben bleiben im Aufgabenpool erhalten.`
        : ''
    ]
    const confirmed = await dialogs.confirm.value?.openDialog(
      'Aus Kurs entfernen?',
      [`„${competency.name}“ wird aus diesem Kurs entfernt.`, ...details].filter(Boolean).join(' '),
      'Entfernen'
    )
    if (!confirmed) return
    try {
      await content.removeCompetencyFromCourse(competency.id)
      content.showMessage(`„${competency.name}“ wurde aus dem Kurs entfernt.`)
    } catch (error) {
      showError('Die Kompetenz konnte nicht vollständig entfernt werden.', error)
    }
  }

  async function linkQuestions(competency: Competency) {
    try {
      const candidates: Question[] = await content.getLinkableQuestions()
      const ids: string[] | false = await dialogs.link.value?.openDialog(competency, candidates)
      if (!ids) return
      await content.linkQuestions(
        candidates.filter((question) => ids.includes(question.id)),
        competency.id
      )
      content.showMessage(
        `${ids.length} ${ids.length === 1 ? 'Aufgabe' : 'Aufgaben'} zu „${competency.name}“ zugeordnet.`
      )
    } catch (error) {
      showError('Die Aufgaben konnten nicht zugeordnet werden.', error)
    }
  }

  async function unlinkQuestion(question: Question, competency: Competency) {
    const confirmed = await dialogs.confirm.value?.openDialog(
      'Zuordnung lösen?',
      `Die Aufgabe gehört danach nicht mehr zu „${competency.name}“. Sie bleibt im Aufgabenpool erhalten.`,
      'Zuordnung lösen'
    )
    if (!confirmed) return
    try {
      await content.unlinkQuestion(question, competency.id)
      content.showMessage('Zuordnung gelöst.')
    } catch (error) {
      showError('Die Zuordnung konnte nicht gelöst werden.', error)
    }
  }

  async function deleteQuestion(question: Question) {
    const confirmed = await dialogs.confirm.value?.openDialog(
      'Aufgabe endgültig löschen?',
      `„${question.text}“ wird überall gelöscht. Das lässt sich nicht rückgängig machen.`,
      'Löschen'
    )
    if (!confirmed) return
    try {
      await content.deleteQuestion(question.id)
      content.showMessage('Aufgabe gelöscht.')
    } catch (error) {
      showError('Die Aufgabe konnte nicht gelöscht werden.', error)
    }
  }

  return { editCompetency, removeCompetency, linkQuestions, unlinkQuestion, deleteQuestion }
}
