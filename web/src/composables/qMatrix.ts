import type { Question, QuestionCompetencyLink } from '@/model/types'

function normalizeQuestionLinks(question: Question): QuestionCompetencyLink[] {
  if (question.competencyLinks && question.competencyLinks.length > 0) {
    return question.competencyLinks
      .filter((link) => !!link.competencyId)
      .map((link) => ({
        competencyId: link.competencyId,
        weight: link.weight ?? 1,
        relation: link.relation ?? 'required'
      }))
  }

  // Backward compatibility for existing data model.
  return question.competencyIds.map((competencyId) => ({
    competencyId,
    weight: 1,
    relation: 'required'
  }))
}

export function getQuestionCompetencyLinks(question: Question): QuestionCompetencyLink[] {
  return normalizeQuestionLinks(question)
}

export function getQuestionCompetencyIds(question: Question): string[] {
  return [...new Set(normalizeQuestionLinks(question).map((link) => link.competencyId))]
}
