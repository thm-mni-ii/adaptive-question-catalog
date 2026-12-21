import type Course from '@/model/Course'

/** Fester Kurs, solange es keine Kursverwaltung gibt. */
export const courseMocks: Course[] = [
  {
    id: 1,
    name: 'Datenbanksysteme',
    description:
      'Datenorganisation, Datenbankmodellierung und Grundlagen relationaler Datenbanksysteme.',
    visibility: true
  }
]

export function getCourseById(courseId: string): Course | undefined {
  return courseMocks.find((course) => String(course.id) === courseId)
}
