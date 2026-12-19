import type Question from '@/model/Question'
import apiV2 from '@/services/apiV2Client'
import type { AxiosResponse } from 'axios'

class QuestionService {
  getQuestion(questionId: string): Promise<AxiosResponse<Question>> {
    return apiV2.get<Question>(`/questions/${questionId}`)
  }

  createQuestion(question: Question): Promise<AxiosResponse<Question>> {
    const payload = { ...question, id: undefined }
    return apiV2.post<Question>('/questions', payload)
  }

  updateQuestion(question: Question): Promise<AxiosResponse<Question>> {
    const { id, ...payload } = question
    return apiV2.put<Question>(`/questions/${id}`, payload)
  }

  deleteQuestion(questionId: string): Promise<AxiosResponse<void>> {
    return apiV2.delete(`/questions/${questionId}`)
  }

  getAllQuestions(): Promise<AxiosResponse<Question[]>> {
    return apiV2.get<Question[]>('/questions')
  }
}

export default new QuestionService()
