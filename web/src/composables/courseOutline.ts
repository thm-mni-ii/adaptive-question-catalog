import type { Competency, Question } from '@/model/types'
import { getQuestionCompetencyIds } from '@/composables/qMatrix'

/** Ab so vielen Aufgaben gilt eine Kompetenz in der Oberfläche als ausreichend bestückt. */
const RECOMMENDED_QUESTIONS = 3

export interface OutlineItem {
  competency: Competency
  /** 0 = das Thema selbst, 1 = Kompetenz, 2+ = Unterkompetenz. */
  depth: number
  questions: Question[]
  /** Gruppiert weitere Kompetenzen und braucht deshalb keine eigenen Aufgaben. */
  isGroup: boolean
  /** Fehlende Aufgaben bis zur Empfehlung, bei Gruppen immer 0. */
  missing: number
}

export interface OutlineTopic {
  competency: Competency
  items: OutlineItem[]
}

export interface OutlineSummary {
  competencyCount: number
  questionCount: number
}

/**
 * Gliedert die Kompetenzen eines Kurses in Themen (oberste Ebene) und die darunter
 * liegenden Kompetenzen. Ein Thema erscheint nur dann selbst als Eintrag, wenn ihm
 * direkt Aufgaben zugeordnet sind.
 */
export function buildCourseOutline(
  competencies: Competency[],
  questions: Question[]
): OutlineTopic[] {
  const ids = new Set(competencies.map((competency) => competency.id))
  const children = new Map<string, Competency[]>()
  const roots: Competency[] = []
  for (const competency of competencies) {
    if (competency.parentId && ids.has(competency.parentId)) {
      children.set(competency.parentId, [...(children.get(competency.parentId) ?? []), competency])
    } else {
      roots.push(competency)
    }
  }

  const questionsById = new Map<string, Question[]>()
  for (const question of questions) {
    for (const id of getQuestionCompetencyIds(question)) {
      questionsById.set(id, [...(questionsById.get(id) ?? []), question])
    }
  }

  const toItem = (competency: Competency, depth: number): OutlineItem => {
    const own = questionsById.get(competency.id) ?? []
    const isGroup = children.has(competency.id)
    return {
      competency,
      depth,
      questions: own,
      isGroup,
      missing: isGroup ? 0 : Math.max(0, RECOMMENDED_QUESTIONS - own.length)
    }
  }

  return roots.map((root) => {
    const items: OutlineItem[] = questionsById.has(root.id) ? [toItem(root, 0)] : []
    const visit = (parentId: string, depth: number) => {
      for (const child of children.get(parentId) ?? []) {
        items.push(toItem(child, depth))
        visit(child.id, depth + 1)
      }
    }
    visit(root.id, 1)
    return { competency: root, items }
  })
}

export function summarizeOutline(topics: OutlineTopic[], questions: Question[]): OutlineSummary {
  const items = topics.flatMap((topic) => topic.items)
  return {
    competencyCount: items.filter((item) => item.depth > 0 || !item.isGroup).length,
    questionCount: questions.length
  }
}
