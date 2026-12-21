import type QuestionType from '../enums/QuestionType.ts'

/** API-Format einer Aufgabe, siehe `api/backend/v2/src/question/question.model.ts`. */
export default interface Question {
  id?: string
  text?: string
  title?: string
  competencyIds: string[]
  competencyLinks?: {
    competencyId: string
    weight?: number
    relation?: 'required' | 'supporting'
  }[]
  questionType: QuestionType
  questionConfiguration: any
  difficulty: number
  excludeFromAlgorithm?: boolean
}
