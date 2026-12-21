/**
 * Server-side grading of a training assessment attempt. Marks come from the
 * assessment's own questions, never from the submitted answers: a question
 * with a stored `correctAnswer` is graded here; an answered question without
 * one (an essay or short answer) leaves the attempt pending review.
 */
export interface GradedAnswer {
  index: number;
  questionId: string | null;
  answer: string | null;
  isCorrect: boolean | null;
  marksObtained: number;
  marks: number;
}

export interface GradeResult {
  answers: GradedAnswer[];
  obtained: number;
  /** Some answered question has no answer key: a person has to mark it. */
  pendingReview: boolean;
}

type Q = Record<string, unknown>;
type A = Record<string, unknown>;

const norm = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase();
const qid = (q: Q) => {
  const id = q.questionId ?? q.id;
  return id == null ? null : String(id);
};

function answerFor(q: Q, i: number, answers: A[]): A | undefined {
  const id = qid(q);
  if (id != null) {
    const byId = answers.find((a) => a?.questionId != null && String(a.questionId) === id);
    if (byId) return byId;
  }
  return answers.find((a) => Number(a?.index) === i && a?.questionId == null);
}

function matches(key: unknown, given: unknown): boolean {
  if (Array.isArray(key)) {
    const want = key.map(norm).sort();
    const got = (Array.isArray(given) ? given : [given]).map(norm).sort();
    return want.length === got.length && want.every((w, i) => w === got[i]);
  }
  return norm(key) === norm(given);
}

export function gradeAttempt(
  questions: Q[] | null | undefined,
  answers: A[] | null | undefined,
): GradeResult {
  const qs = Array.isArray(questions) ? questions : [];
  const as = Array.isArray(answers) ? answers : [];
  let obtained = 0;
  let pendingReview = false;
  const graded = qs.map((q, index): GradedAnswer => {
    const marks = Math.max(0, Number(q.marks) || 0);
    const a = answerFor(q, index, as);
    const given = a?.answer;
    const answered = given != null && norm(given) !== '';
    const base = {
      index,
      questionId: qid(q),
      answer: answered ? (Array.isArray(given) ? given.join(', ') : String(given)) : null,
      marks,
    };
    if (!answered) return { ...base, isCorrect: false, marksObtained: 0 };
    if (q.correctAnswer == null || norm(q.correctAnswer) === '') {
      pendingReview = true;
      return { ...base, isCorrect: null, marksObtained: 0 };
    }
    const ok = matches(q.correctAnswer, given);
    if (ok) obtained += marks;
    return { ...base, isCorrect: ok, marksObtained: ok ? marks : 0 };
  });
  return { answers: graded, obtained, pendingReview };
}

/** Answer keys stay on the server: the API sends questions without them. */
export function withoutAnswerKeys<T extends { questions?: Q[] | null }>(assessment: T): T {
  if (!Array.isArray(assessment?.questions)) return assessment;
  return {
    ...assessment,
    questions: assessment.questions.map((q) => {
      const { correctAnswer, ...rest } = q;
      return { ...rest, hasAnswerKey: correctAnswer != null && norm(correctAnswer) !== '' };
    }),
  };
}

/**
 * An edit sends questions back without their keys (the API never showed
 * them): keep each stored key for a question with the same id that comes
 * back without one.
 */
export function keepAnswerKeys(stored: Q[] | null | undefined, incoming: Q[]): Q[] {
  const keys = new Map<string, unknown>();
  for (const q of Array.isArray(stored) ? stored : []) {
    const id = qid(q);
    if (id != null && q.correctAnswer != null) keys.set(id, q.correctAnswer);
  }
  return incoming.map((q) => {
    const { hasAnswerKey: _drop, ...rest } = q;
    const id = qid(rest);
    return rest.correctAnswer == null && id != null && keys.has(id)
      ? { ...rest, correctAnswer: keys.get(id) }
      : rest;
  });
}
