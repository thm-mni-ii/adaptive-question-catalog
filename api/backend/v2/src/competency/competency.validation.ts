import { ValidationError } from "../shared/errors";
import { CompetencyInput, CompetencyUpdate } from "./competency.model";

function assertString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ValidationError(`Field "${field}" must be a non-empty string`);
  }
}

/** Die Beschreibung ist optional und darf deshalb auch leer sein. */
function assertDescription(value: unknown): void {
  if (value !== undefined && typeof value !== "string") {
    throw new ValidationError('Field "description" must be a string');
  }
}

function assertStringArray(value: unknown, field: string): asserts value is string[] {
  if (
    !Array.isArray(value) ||
    value.some((entry) => typeof entry !== "string" || entry.trim().length === 0)
  ) {
    throw new ValidationError(`Field "${field}" must be an array of non-empty strings`);
  }
}

/**
 * MongoDB speichert nicht gesetzte Felder als null und liefert sie so aus. Clients
 * schicken das Objekt unverändert zurück, deshalb gilt null hier als nicht angegeben.
 */
function withoutEmptyFields(body: object): Record<string, unknown> {
  const optionalFields = ["description", "courseIds", "category", "prerequisites"];
  return Object.fromEntries(
    Object.entries(body).filter(([key, value]) => value !== null || !optionalFields.includes(key))
  );
}

function assertPrerequisites(value: unknown): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    throw new ValidationError('Field "prerequisites" must be an array');
  }
  for (const prerequisite of value) {
    if (typeof prerequisite !== "object" || prerequisite === null) {
      throw new ValidationError("Each prerequisite must be an object");
    }
    const p = prerequisite as Record<string, unknown>;
    assertString(p.competencyId, "prerequisites[].competencyId");
    if (typeof p.minimumMastery !== "number" || Number.isNaN(p.minimumMastery)) {
      throw new ValidationError('Field "prerequisites[].minimumMastery" must be a number');
    }
  }
}

export function validateCompetencyInput(body: unknown): CompetencyInput {
  if (typeof body !== "object" || body === null) {
    throw new ValidationError("Request body must be an object");
  }
  const b = withoutEmptyFields(body);

  assertString(b.name, "name");
  assertPrerequisites(b.prerequisites);

  assertDescription(b.description);
  if (b.courseIds !== undefined) assertStringArray(b.courseIds, "courseIds");
  if (b.category !== undefined) assertString(b.category, "category");
  if (b.parentId !== undefined && b.parentId !== null) assertString(b.parentId, "parentId");

  return {
    name: b.name as string,
    description: b.description as string | undefined,
    courseIds: b.courseIds as string[] | undefined,
    parentId: b.parentId as string | null | undefined,
    category: b.category as string | undefined,
    prerequisites: b.prerequisites as CompetencyInput["prerequisites"]
  };
}

export function validateCompetencyUpdate(body: unknown): CompetencyUpdate {
  if (typeof body !== "object" || body === null) {
    throw new ValidationError("Request body must be an object");
  }
  const b = withoutEmptyFields(body);

  if (b.name !== undefined) assertString(b.name, "name");
  assertDescription(b.description);
  if (b.courseIds !== undefined) assertStringArray(b.courseIds, "courseIds");
  if (b.category !== undefined) assertString(b.category, "category");
  if (b.parentId !== undefined && b.parentId !== null) assertString(b.parentId, "parentId");
  assertPrerequisites(b.prerequisites);

  return b as CompetencyUpdate;
}

export function validateCourseIdFilter(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  assertString(value, "courseId");
  return value;
}
