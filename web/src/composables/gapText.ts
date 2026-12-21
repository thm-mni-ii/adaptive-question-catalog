import type FillInTheBlanks from '@/model/questionTypes/FillInTheBlanks'

export type TextPart = FillInTheBlanks['textParts'][number]

const escapeText = (text: string) => text.replace(/[\\[\]]/g, '\\$&')
const unescapeText = (text: string) => text.replace(/\\([\\[\]])/g, '$1')

/** Verbindet die Abschnitte und ergänzt Leerzeichen, wo frühere Aufgaben sie verloren haben. */
function joinParts(parts: TextPart[], render: (part: TextPart) => string): string {
  const isTrimmed = parts.every((part) => part.text === part.text.trim())
  return parts.reduce((result, part, index) => {
    const needsSpace =
      isTrimmed &&
      index > 0 &&
      !/^[.,;:!?)]/.test(part.text) &&
      !parts[index - 1].text.endsWith('(')
    return result + (needsSpace ? ' ' : '') + render(part)
  }, '')
}

/**
 * Schreibweise für den Editor: Lücken stehen in eckigen Klammern. Echte Klammern
 * im Text werden mit einem Backslash geschützt.
 */
export function gapPartsToText(parts: TextPart[]): string {
  return joinParts(parts, (part) =>
    part.isBlank ? `[${escapeText(part.text)}]` : escapeText(part.text)
  )
}

/** Lesbare Kurzfassung für Listen, z.B. „Ein ____ ist eindeutig.“ */
export function gapPartsToTitle(parts: TextPart[]): string {
  return joinParts(parts, (part) => (part.isBlank ? '____' : part.text)).trim()
}

/**
 * Liest die Schreibweise des Editors. Falsche Antworten und Alternativen einer Lücke
 * bleiben erhalten, solange ihre Antwort gleich bleibt oder nur umbenannt wird.
 *
 * @param previous Abschnitte vor der Änderung.
 * @param known Alle Lücken, die es in diesem Entwurf schon gab.
 */
export function textToGapParts(
  text: string,
  previous: TextPart[] = [],
  known: TextPart[] = []
): TextPart[] {
  const tokens = text.match(/\[(?:\\.|[^\\[\]])*\]|(?:\\[\s\S]|[^\\[])+|[\s\S]/g) ?? []
  const isGap = (token: string) => token.length > 1 && token.startsWith('[') && token.endsWith(']')
  const previousGaps = previous.filter((part) => part.isBlank)
  const isSameCount = tokens.filter(isGap).length === previousGaps.length

  const parts: TextPart[] = []
  let gapIndex = 0
  for (const token of tokens) {
    if (!isGap(token)) {
      const last = parts[parts.length - 1]
      if (last && !last.isBlank) last.text += unescapeText(token)
      else parts.push({ order: parts.length, text: unescapeText(token), isBlank: false })
      continue
    }
    const answer = unescapeText(token.slice(1, -1)).trim()
    const position = gapIndex++
    const hasAnswer = (part: TextPart) => part.text.trim() === answer
    const sameAnswer = previousGaps.find(hasAnswer) ?? known.find(hasAnswer)
    const source = sameAnswer ?? (isSameCount ? previousGaps[position] : undefined)
    const distractors = source?.distractors?.filter((item) => item !== answer)
    parts.push({
      order: parts.length,
      text: answer,
      isBlank: true,
      ...(distractors?.length ? { distractors } : {}),
      ...(sameAnswer?.acceptedAlternatives
        ? { acceptedAlternatives: sameAnswer.acceptedAlternatives }
        : {})
    })
  }
  return parts
}
