import { useState } from "react";

export type QuizQuestion = {
  prompt: string;
  choices: string[];
  correct_index: number;
};

export type QuizState = {
  title: string;
  questions: QuizQuestion[];
  created?: boolean;
};

type Props = {
  quiz: QuizState | null | undefined;
};

export function QuizPanel({ quiz }: Props) {
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  if (!quiz?.questions?.length) {
    return (
      <section className="quiz-panel" aria-label="Quiz">
        <h2>Quiz</h2>
        <p className="quiz-empty">
          Ask the assistant for a quiz (topic + number of questions). It will call{" "}
          <code>create_quiz</code> and the questions will appear here from shared state.
        </p>
      </section>
    );
  }

  const q = quiz.questions[index];
  const total = quiz.questions.length;

  function pick(choiceIndex: number) {
    const ok = choiceIndex === q.correct_index;
    setFeedback(
      ok ? "Correct." : `Incorrect. The right answer was: ${q.choices[q.correct_index]}`,
    );
    if (ok) setScore((s) => s + 1);
  }

  function next() {
    if (index >= total - 1) {
      setDone(true);
      setFeedback(null);
      return;
    }
    setFeedback(null);
    setIndex((i) => i + 1);
  }

  function reset() {
    setIndex(0);
    setFeedback(null);
    setScore(0);
    setDone(false);
  }

  return (
    <section className="quiz-panel" aria-label="Quiz">
      <h2>{quiz.title}</h2>
      {done ? (
        <div className="quiz-done">
          <p>
            Finished. Score: <strong>{score}</strong> / {total}
          </p>
          <button type="button" className="quiz-btn" onClick={reset}>
            Review again
          </button>
        </div>
      ) : (
        <>
          <p className="quiz-meta">
            Question {index + 1} of {total}
          </p>
          <p className="quiz-prompt">{q.prompt}</p>
          <ul className="quiz-choices">
            {q.choices.map((c, i) => (
              <li key={`${index}-${i}-${c.slice(0, 20)}`}>
                <button
                  type="button"
                  className="quiz-choice-btn"
                  disabled={!!feedback}
                  onClick={() => pick(i)}
                >
                  {c}
                </button>
              </li>
            ))}
          </ul>
          {feedback ? (
            <p className={feedback.startsWith("Correct") ? "quiz-ok" : "quiz-bad"}>{feedback}</p>
          ) : null}
          {feedback ? (
            <button type="button" className="quiz-btn" onClick={next}>
              {index >= total - 1 ? "Finish" : "Next question"}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
