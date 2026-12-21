import QuestionType from '@/enums/QuestionType'

const matrixMeta = { label: 'Matrix', icon: 'mdi-table-check' }

export const questionTypeMeta: Record<QuestionType, { label: string; icon: string }> = {
  [QuestionType.Choice]: { label: 'Multiple Choice', icon: 'mdi-checkbox-multiple-marked-outline' },
  [QuestionType.FillInTheBlanks]: { label: 'Lückentext', icon: 'mdi-form-textbox' },
  [QuestionType.Matching]: { label: 'Zuordnung', icon: 'mdi-vector-link' }
}

/** Wie `questionTypeMeta`, unterscheidet aber die Matrix von der einfachen Auswahl. */
export function getQuestionTypeMeta(question: {
  questionType: QuestionType
  questionConfiguration?: any
}): { label: string; icon: string } {
  if (
    question.questionType === QuestionType.Choice &&
    question.questionConfiguration?.multipleColumn
  ) {
    return matrixMeta
  }
  return (
    questionTypeMeta[question.questionType] ?? { label: 'Unbekannt', icon: 'mdi-help-circle-outline' }
  )
}

export function getDifficultyLabel(difficulty: number): string {
  if (difficulty < 0.4) return 'Leicht'
  return difficulty < 0.7 ? 'Mittel' : 'Schwer'
}
