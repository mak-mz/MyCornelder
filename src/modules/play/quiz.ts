/** Quiz scoring. Runs only on the server; the answer key never reaches the browser. */

export interface QuizQuestion {
  id: string;
  prompt: string;
  kind: "SINGLE_CHOICE" | "TRUE_FALSE";
  options: readonly string[];
  correctIndex: number;
}

/** What the browser receives: no `correctIndex`. */
export type PublicQuizQuestion = Omit<QuizQuestion, "correctIndex">;

export interface QuizResult {
  correct: number;
  total: number;
  /** Percentage 0–100, rounded down. */
  score: number;
  passed: boolean;
}

/** Answers keyed by question id; the value is the chosen option index. */
export type QuizAnswers = Readonly<Record<string, number>>;

export function toPublicQuestions(
  questions: readonly QuizQuestion[],
): PublicQuizQuestion[] {
  return questions.map(({ id, prompt, kind, options }) => ({
    id,
    prompt,
    kind,
    options,
  }));
}

/**
 * Scores answers against the key. Missing, unknown or out-of-range answers
 * count as wrong. A quiz without questions never passes.
 */
export function scoreQuiz(
  questions: readonly QuizQuestion[],
  answers: QuizAnswers,
  passingScore: number,
): QuizResult {
  const total = questions.length;
  if (total === 0) return { correct: 0, total: 0, score: 0, passed: false };
  const correct = questions.filter((question) => {
    const chosen = answers[question.id];
    return (
      Number.isInteger(chosen) &&
      chosen !== undefined &&
      chosen >= 0 &&
      chosen < question.options.length &&
      chosen === question.correctIndex
    );
  }).length;
  const score = Math.floor((correct / total) * 100);
  return { correct, total, score, passed: score >= passingScore };
}

/** Reads `answer_<questionId>` form fields into a QuizAnswers map. */
export function answersFromForm(
  entries: Iterable<[string, FormDataEntryValue]>,
): Record<string, number> {
  const answers: Record<string, number> = {};
  for (const [key, value] of entries) {
    if (!key.startsWith("answer_") || typeof value !== "string") continue;
    const index = Number.parseInt(value, 10);
    if (Number.isInteger(index)) answers[key.slice("answer_".length)] = index;
  }
  return answers;
}

/** Options shown for true/false questions (stored like any other options). */
export const TRUE_FALSE_OPTIONS = ["Verdadeiro", "Falso"] as const;
