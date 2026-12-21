import {
  gradeAttempt,
  keepAnswerKeys,
  withoutAnswerKeys,
} from '../../../../src/modules/hr/services/assessment-grading';

describe('gradeAttempt', () => {
  const questions = [
    { id: 'q1', q: 'Gas for TIG?', type: 'mcq', marks: 5, correctAnswer: 'Argon' },
    { id: 'q2', q: 'Pick two', type: 'multi', marks: 4, correctAnswer: ['a', 'c'] },
    { id: 'q3', q: 'Explain distortion', type: 'short', marks: 10 },
  ];

  it('marks from the answer key, ignoring marks the client sends', () => {
    const r = gradeAttempt(questions, [
      { questionId: 'q1', answer: ' argon ', marksObtained: 99, isCorrect: true },
      { questionId: 'q2', answer: ['c', 'b'], marksObtained: 4 },
    ]);
    expect(r.obtained).toBe(5);
    expect(r.answers.map((a) => a.isCorrect)).toEqual([true, false, false]);
    expect(r.pendingReview).toBe(false);
  });

  it('an answered question without a key needs review', () => {
    const r = gradeAttempt(questions, [
      { questionId: 'q2', answer: ['c', 'a'] },
      { questionId: 'q3', answer: 'Heat input' },
    ]);
    expect(r.obtained).toBe(4);
    expect(r.pendingReview).toBe(true);
    expect(r.answers[2]).toMatchObject({ isCorrect: null, marksObtained: 0, answer: 'Heat input' });
  });

  it('matches by position when questions have no ids', () => {
    const r = gradeAttempt([{ marks: 2, correctAnswer: 'x' }], [{ index: 0, answer: 'X' }]);
    expect(r.obtained).toBe(2);
  });

  it('an empty submission scores nothing', () => {
    expect(gradeAttempt(questions, [])).toMatchObject({ obtained: 0, pendingReview: false });
    expect(gradeAttempt(null, null)).toMatchObject({ obtained: 0, answers: [] });
  });
});

describe('answer keys', () => {
  it('are not sent to the browser', () => {
    const view = withoutAnswerKeys({
      id: 'a',
      questions: [
        { id: 'q1', q: 'x', correctAnswer: 'Argon' },
        { id: 'q2', q: 'y' },
      ],
    });
    expect(view.questions).toEqual([
      { id: 'q1', q: 'x', hasAnswerKey: true },
      { id: 'q2', q: 'y', hasAnswerKey: false },
    ]);
  });

  it('survive an edit that sends questions back without them', () => {
    const merged = keepAnswerKeys(
      [{ id: 'q1', correctAnswer: 'Argon' }],
      [
        { id: 'q1', q: 'Gas?', hasAnswerKey: true },
        { id: 'q2', q: 'New', correctAnswer: 'b' },
      ],
    );
    expect(merged).toEqual([
      { id: 'q1', q: 'Gas?', correctAnswer: 'Argon' },
      { id: 'q2', q: 'New', correctAnswer: 'b' },
    ]);
  });
});
