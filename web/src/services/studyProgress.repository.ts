import axios from 'axios'
import type { QuestionAttempt, StudySession } from '@/model/types'
import studySessionService from '@/services/studySession.service'

/**
 * Speichert den Lernfortschritt. Die IDs vergibt der Server, deshalb liefern
 * `createSession` und `saveAttempt` den gespeicherten Datensatz zurück.
 */
export interface StudyProgressRepository {
  createSession(session: StudySession): Promise<StudySession>
  saveSession(session: StudySession): Promise<void>
  saveAttempt(attempt: QuestionAttempt): Promise<QuestionAttempt>
  getSession(sessionId: string): Promise<StudySession | null>
  getStudentSessions(studentId: string): Promise<StudySession[]>
  getAttempts(sessionId: string): Promise<QuestionAttempt[]>
  getStudentHistory(studentId: string): Promise<QuestionAttempt[]>
}

function sortedAttempts(attempts: QuestionAttempt[]): QuestionAttempt[] {
  return [...attempts].sort((a, b) => a.submittedAt - b.submittedAt || a.id.localeCompare(b.id))
}

function withHistory(session: StudySession, attempts: QuestionAttempt[]): StudySession {
  const ordered = sortedAttempts(attempts)
  const snapshots = ordered
    .filter((attempt) => {
      const snapshot = attempt.sessionStateAfter
      if (!snapshot || (session.completedAt != null && snapshot.completedAt == null)) return false
      return snapshot.updatedAt > session.updatedAt
        || (snapshot.updatedAt === session.updatedAt && session.completedAt == null)
    })
    .sort((a, b) => a.sessionStateAfter!.updatedAt - b.sessionStateAfter!.updatedAt
      || a.submittedAt - b.submittedAt || a.id.localeCompare(b.id))
  const latest = snapshots[snapshots.length - 1]?.sessionStateAfter
  return {
    ...session,
    ...latest,
    courseId: latest ? latest.courseId : session.courseId,
    completedAt: latest ? latest.completedAt : session.completedAt,
    // Retry snapshots never replace identity or the server's algorithm configuration.
    id: session.id,
    studentId: session.studentId,
    algorithm: session.algorithm,
    history: ordered.map((attempt) => ({
      questionId: attempt.questionId,
      competencyIds: attempt.competencyIds,
      score: attempt.evaluation.score,
      answeredAt: attempt.submittedAt
    }))
  }
}

/** Verwirft lokal erzeugte Sitzungs-IDs und nutzt die eines Versuchs als Retry-Schlüssel. */
class HttpStudyProgressRepository implements StudyProgressRepository {
  async createSession(session: StudySession): Promise<StudySession> {
    const { id, history, algorithm, ...sessionInput } = session
    void id
    void history
    void algorithm
    const response = await studySessionService.createSession(sessionInput)
    return { ...response.data, history: [] }
  }

  async saveSession(session: StudySession): Promise<void> {
    const { id, studentId, history, algorithm, ...replacement } = session
    void studentId
    void history
    void algorithm
    const sessionId = id
    await studySessionService.replaceSession(sessionId, replacement)
  }

  async saveAttempt(attempt: QuestionAttempt): Promise<QuestionAttempt> {
    const { id, ...attemptInput } = attempt
    const response = await studySessionService.createAttempt(attempt.sessionId, {
      ...attemptInput,
      clientAttemptId: attempt.clientAttemptId ?? id
    })
    return response.data
  }

  async getSession(sessionId: string): Promise<StudySession | null> {
    try {
      const [sessionResponse, attemptsResponse] = await Promise.all([
        studySessionService.getSession(sessionId),
        studySessionService.getAttempts(sessionId)
      ])
      const attempts = attemptsResponse.data
      return withHistory(sessionResponse.data, attempts)
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return null
      }
      throw error
    }
  }

  async getStudentSessions(studentId: string): Promise<StudySession[]> {
    const response = await studySessionService.getSessions(studentId)
    return Promise.all(
      response.data.map(async (session) => {
        const attempts = await this.getAttempts(session.id)
        return withHistory(session, attempts)
      })
    )
  }

  async getAttempts(sessionId: string): Promise<QuestionAttempt[]> {
    const response = await studySessionService.getAttempts(sessionId)
    return sortedAttempts(response.data)
  }

  async getStudentHistory(studentId: string): Promise<QuestionAttempt[]> {
    const sessionsResponse = await studySessionService.getSessions(studentId)
    const attempts = await Promise.all(
      sessionsResponse.data.map(async (session) => {
        const response = await studySessionService.getAttempts(session.id)
        return response.data
      })
    )
    return sortedAttempts(attempts
      .flat()
      .filter((attempt) => attempt.studentId === studentId))
  }
}

export const studyProgressRepository = new HttpStudyProgressRepository()
