import { describe, expect, it } from "vitest";
import { type QuizQuestion, answersFromForm, scoreQuiz, toPublicQuestions } from "./quiz";

const QUESTIONS: QuizQuestion[] = [
  {
    id: "q1",
    prompt: "Em que cidade fica o Porto da Beira?",
    kind: "SINGLE_CHOICE",
    options: ["Maputo", "Beira", "Nacala"],
    correctIndex: 1,
  },
  {
    id: "q2",
    prompt: "O Corredor da Beira liga o porto ao Zimbabwe.",
    kind: "TRUE_FALSE",
    options: ["Verdadeiro", "Falso"],
    correctIndex: 0,
  },
  {
    id: "q3",
    prompt: "Qual equipamento move contentores no cais?",
    kind: "SINGLE_CHOICE",
    options: ["Pórtico", "Empilhador manual"],
    correctIndex: 0,
  },
  {
    id: "q4",
    prompt: "O EPI é opcional na zona operacional.",
    kind: "TRUE_FALSE",
    options: ["Verdadeiro", "Falso"],
    correctIndex: 1,
  },
];

describe("scoreQuiz", () => {
  it("scores all correct answers as 100 and passes", () => {
    const result = scoreQuiz(QUESTIONS, { q1: 1, q2: 0, q3: 0, q4: 1 }, 75);
    expect(result).toEqual({ correct: 4, total: 4, score: 100, passed: true });
  });

  it("passes exactly at the passing score", () => {
    const result = scoreQuiz(QUESTIONS, { q1: 1, q2: 0, q3: 0, q4: 0 }, 75);
    expect(result.score).toBe(75);
    expect(result.passed).toBe(true);
  });

  it("fails below the passing score", () => {
    const result = scoreQuiz(QUESTIONS, { q1: 0, q2: 0, q3: 1 }, 75);
    expect(result.correct).toBe(1);
    expect(result.passed).toBe(false);
  });

  it("counts missing and out-of-range answers as wrong", () => {
    const result = scoreQuiz(QUESTIONS, { q1: 7, q2: -1, unknown: 1 }, 50);
    expect(result.correct).toBe(0);
    expect(result.passed).toBe(false);
  });

  it("never passes a quiz without questions", () => {
    expect(scoreQuiz([], {}, 0).passed).toBe(false);
  });
});

describe("toPublicQuestions", () => {
  it("removes the answer key", () => {
    const publicQuestions = toPublicQuestions(QUESTIONS);
    expect(publicQuestions).toHaveLength(4);
    for (const question of publicQuestions) {
      expect(question).not.toHaveProperty("correctIndex");
    }
  });
});

describe("answersFromForm", () => {
  it("reads answer_<id> fields and ignores the rest", () => {
    const answers = answersFromForm([
      ["answer_q1", "1"],
      ["answer_q2", "abc"],
      ["challengeId", "x"],
    ]);
    expect(answers).toEqual({ q1: 1 });
  });
});
