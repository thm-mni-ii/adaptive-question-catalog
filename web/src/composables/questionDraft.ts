import QuestionType from '@/enums/QuestionType'
import type Question from '@/model/Question'
import type { Choice } from '@/model/questionTypes/Choice'
import type FillInTheBlanks from '@/model/questionTypes/FillInTheBlanks'
import type { Matching } from '@/model/questionTypes/Matching'
import { gapPartsToTitle } from '@/composables/gapText'

/** Aufgabentypen aus Sicht des Editors; die Matrix ist im Datenmodell eine Auswahlaufgabe. */
export type QuestionEditorType = 'Choice' | 'Matrix' | 'FillInTheBlanks' | 'Matching'

export const MAX_QUESTION_TEXT = 500
const INITIAL_ROWS = 4

const isFilled = (text?: string) => Boolean(text?.trim())

const emptyRows = () =>
  Array.from({ length: INITIAL_ROWS }, (_, index) => ({
    id: index + 1,
    text: '',
    correctAnswers: [] as number[]
  }))

export function getEditorType(question: Question): QuestionEditorType {
  const type = String(question.questionType)
  if (type === 'Matching' || type === 'matching') return 'Matching'
  if (type === 'FillInTheBlanks' || type === 'fill-in-the-blank') return 'FillInTheBlanks'
  const configuration = question.questionConfiguration
  return type === 'matrix' ||
    configuration?.multipleColumn === true ||
    (configuration?.answerColumns?.length ?? 0) > 1
    ? 'Matrix'
    : 'Choice'
}

export function createConfiguration(
  type: QuestionEditorType
): Choice | FillInTheBlanks | Matching {
  if (type === 'FillInTheBlanks') return { showBlanks: true, textParts: [] }
  if (type === 'Matching') {
    const categories = [1, 2].map(() => ({ id: crypto.randomUUID(), label: '' }))
    return {
      categories,
      items: categories.map((category) => ({
        id: crypto.randomUUID(),
        text: '',
        correctCategoryId: category.id
      }))
    }
  }
  if (type === 'Matrix') {
    return {
      multipleRow: false,
      multipleColumn: true,
      answerColumns: [
        { id: 1, name: 'Richtig' },
        { id: 2, name: 'Falsch' }
      ],
      optionRows: emptyRows()
    }
  }
  return {
    answerMode: 'single',
    multipleRow: false,
    multipleColumn: false,
    answerColumns: [{ id: 1, name: '' }],
    optionRows: emptyRows()
  }
}

export function createQuestionDraft(competencyIds: string[] = []): Question {
  return {
    text: '',
    competencyIds: [...competencyIds],
    questionType: QuestionType.Choice,
    difficulty: 0.5,
    questionConfiguration: createConfiguration('Choice')
  }
}

/**
 * Bringt einen Entwurf in die Form, die gespeichert und Lernenden gezeigt wird: leer
 * gelassene Zeilen fallen weg, Anzeigetext und Kompetenz-Verknüpfungen ziehen mit.
 */
export function prepareQuestion(
  draft: Question,
  type: QuestionEditorType,
  original?: Question
): Question {
  const question: Question = JSON.parse(JSON.stringify(draft))
  const configuration = question.questionConfiguration

  if (type === 'Choice' || type === 'Matrix') {
    const choice = configuration as Choice
    choice.multipleColumn = type === 'Matrix'
    if (type === 'Choice') choice.answerColumns = choice.answerColumns.slice(0, 1)
    const columnIds = new Set(choice.answerColumns.map((column) => column.id))
    choice.optionRows = choice.optionRows
      .map((row) => ({
        ...row,
        correctAnswers: (row.correctAnswers ?? []).filter((id) => columnIds.has(id))
      }))
      .filter((row) => isFilled(row.text) || row.correctAnswers.length > 0)
  } else if (type === 'Matching') {
    const matching = configuration as Matching
    matching.items = matching.items.filter((item) => isFilled(item.text))
    const used = new Set(matching.items.map((item) => item.correctCategoryId))
    matching.categories = matching.categories.filter(
      (category) => isFilled(category.label) || used.has(category.id)
    )
  } else {
    // Lernende sehen nur den Lückentext; der Aufgabentext ist sein Name in Listen.
    question.text = gapPartsToTitle((configuration as FillInTheBlanks).textParts).slice(
      0,
      MAX_QUESTION_TEXT
    )
  }

  question.text = question.text?.trim() ?? ''
  // Übungen zeigen `title` an, sofern vorhanden. Ein eigener Titel bleibt unangetastet.
  if (question.title && (!original?.title || original.title === original.text)) {
    question.title = question.text
  }
  if (question.competencyLinks) {
    const links = new Map(question.competencyLinks.map((link) => [link.competencyId, link]))
    question.competencyLinks = question.competencyIds.map(
      (competencyId) =>
        links.get(competencyId) ?? { competencyId, relation: 'required' as const, weight: 1 }
    )
  }
  return question
}

/** Prüft eine mit `prepareQuestion` vorbereitete Aufgabe; leer = kann gespeichert werden. */
export function validateQuestion(question: Question, type: QuestionEditorType): string[] {
  const errors: string[] = []
  const configuration = question.questionConfiguration

  if (type !== 'FillInTheBlanks' && !isFilled(question.text)) {
    errors.push('Der Aufgabentext fehlt.')
  }

  if (type === 'Choice') {
    const choice = configuration as Choice
    const correct = choice.optionRows.filter((row) => row.correctAnswers.length > 0)
    if (choice.optionRows.length === 0) {
      errors.push('Mindestens eine Antwort eintragen.')
    } else if (correct.some((row) => !isFilled(row.text))) {
      errors.push('Eine als richtig markierte Antwort hat noch keinen Text.')
    } else if (correct.length === 0) {
      errors.push('Die richtige Antwort ist noch nicht markiert.')
    } else if (choice.answerMode === 'single' && correct.length > 1) {
      errors.push('Genau eine richtige Antwort markieren oder mehrere Antworten erlauben.')
    }
  } else if (type === 'Matrix') {
    const matrix = configuration as Choice
    if (matrix.answerColumns.some((column) => !isFilled(column.name))) {
      errors.push('Jede Spalte braucht einen Namen.')
    }
    if (matrix.optionRows.length === 0) {
      errors.push('Mindestens eine Zeile eintragen.')
    } else if (matrix.optionRows.some((row) => !isFilled(row.text))) {
      errors.push('Eine markierte Zeile hat noch keinen Text.')
    } else if (!matrix.optionRows.some((row) => row.correctAnswers.length > 0)) {
      errors.push('Mindestens eine zutreffende Antwort markieren.')
    }
  } else if (type === 'FillInTheBlanks') {
    const gaps = (configuration as FillInTheBlanks).textParts
    if (!gaps.some((part) => isFilled(part.text))) {
      errors.push('Der Lückentext fehlt.')
    } else if (!gaps.some((part) => part.isBlank)) {
      errors.push('Mindestens ein Wort in eckige Klammern setzen, damit eine Lücke entsteht.')
    } else if (gaps.some((part) => part.isBlank && !isFilled(part.text))) {
      errors.push('Eine Lücke ist leer. Die richtige Antwort gehört in die Klammern.')
    }
  } else {
    const matching = configuration as Matching
    const categoryIds = new Set(matching.categories.map((category) => category.id))
    if (matching.categories.length === 0) {
      errors.push('Mindestens eine Kategorie eintragen.')
    } else if (matching.categories.some((category) => !isFilled(category.label))) {
      errors.push('Jede verwendete Kategorie braucht einen Namen.')
    }
    if (matching.items.length === 0) {
      errors.push('Mindestens ein Element eintragen.')
    } else if (matching.items.some((item) => !categoryIds.has(item.correctCategoryId))) {
      errors.push('Jedes Element braucht eine Kategorie.')
    }
  }

  if (question.competencyIds.length === 0) errors.push('Mindestens eine Kompetenz auswählen.')
  return errors
}
