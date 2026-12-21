import { Db, ObjectId } from "mongodb";
import type { Competency } from "../competency/competency.model";
import type { Question } from "../question/question.model";
import { validateQuestionInput } from "../question/question.validation";
import catalogData from "./catalog.json";

const catalog = catalogData as unknown as { competencies: Competency[]; questions: Question[] };

const toDocument = <T extends { id: string }>({ id, ...fields }: T) => ({
  _id: new ObjectId(id),
  ...fields
});

/**
 * Füllt eine Datenbank ohne eigene Inhalte mit dem mitgelieferten Katalog.
 *
 * Sobald Aufgaben oder selbst angelegte Kompetenzen vorhanden sind, passiert nichts.
 * Die festen IDs machen einen abgebrochenen Import beim nächsten Start fortsetzbar.
 */
export async function importCatalogIfEmpty(db: Db): Promise<void> {
  const competencies = catalog.competencies.map(toDocument);
  const competencyCollection = db.collection("competency");
  const questionCollection = db.collection("question");

  const [question, ownCompetency] = await Promise.all([
    questionCollection.findOne({}, { projection: { _id: 1 } }),
    competencyCollection.findOne(
      { _id: { $nin: competencies.map((competency) => competency._id) } },
      { projection: { _id: 1 } }
    )
  ]);
  if (question || ownCompetency) return;

  const questions = catalog.questions.map((entry) => {
    validateQuestionInput(entry);
    return toDocument(entry);
  });

  const insertMissing = ({ _id, ...fields }: { _id: ObjectId }) => ({
    updateOne: { filter: { _id }, update: { $setOnInsert: fields }, upsert: true }
  });
  // Aufgaben zuletzt: Erst sie kennzeichnen den Katalog als importiert.
  await competencyCollection.bulkWrite(competencies.map(insertMissing));
  await questionCollection.bulkWrite(questions.map(insertMissing));

  console.log(`Katalog importiert: ${competencies.length} Kompetenzen, ${questions.length} Aufgaben.`);
}
