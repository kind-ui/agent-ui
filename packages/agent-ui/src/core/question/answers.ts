import type { Answers, Question, QuestionOption } from "../../types/index.js";

type Answer = string | string[] | undefined;

/** Whether `answer` holds something. A yes-or-no question always has an answer: unset reads as no. */
export const isAnswered = (answer: Answer, question?: Question) =>
  question?.kind === "boolean" || (Array.isArray(answer) ? answer.length > 0 : (answer ?? "").trim() !== "");

/** The answer to `id`. Ids are host data, so one like `constructor` must not read `Object`'s own. */
export const answerOf = (answers: Answers, id: string): Answer =>
  Object.hasOwn(answers, id) ? answers[id] : undefined;

/** The ids of the required questions with no answer: no value, an empty list or blank text. */
export const missingAnswers = (questions: readonly Question[], answers: Answers): string[] =>
  questions
    .filter((question) => question.required && !isAnswered(answerOf(answers, question.id), question))
    .map(({ id }) => id);

/** Whether a question's answer is text the person types, rather than options to choose. */
export const isTyped = (question: Question) => question.kind !== "single" && question.kind !== "multiple";

export const isChoiceDisabled = (option: QuestionOption) =>
  !!option.disabled || option.disabledReason !== undefined;

/**
 * The answers after choosing `value` for `question`: a single choice replaces the answer, a multiple choice toggles
 * `value` in it, and a typed answer is replaced. An unknown or disabled choice, or a yes-or-no answer other than
 * `"true"` or `"false"`, leaves the answers as they are.
 */
export const applyAnswer = (question: Question, answers: Answers, value: string): Answers => {
  if (question.kind === "boolean" && value !== "true" && value !== "false") return answers;
  if (isTyped(question)) return { ...answers, [question.id]: value };
  if (!question.options?.some((option) => option.value === value && !isChoiceDisabled(option)))
    return answers;
  if (question.kind === "single") return { ...answers, [question.id]: value };
  const current = answerOf(answers, question.id);
  const chosen = Array.isArray(current) ? current : [];
  return {
    ...answers,
    [question.id]: chosen.includes(value) ? chosen.filter((item) => item !== value) : [...chosen, value],
  };
};

/**
 * The answer in words: the chosen options' labels in their order, joined with commas, "Yes" or "No", "Provided" for a
 * secret, or the trimmed text.
 */
export const answerText = (question: Question, answer: Answer, resolved = false): string | undefined => {
  if (question.kind === "boolean") {
    if (resolved && answer !== "true" && answer !== "false") return undefined;
    return answer === "true" ? "Yes" : "No";
  }
  if (!isAnswered(answer)) return undefined;
  if (question.kind === "secret") return "Provided";
  if (isTyped(question)) return String(answer).trim();
  const chosen = Array.isArray(answer) ? answer : [answer];
  const labels = (question.options ?? [])
    .filter((option) => chosen.includes(option.value))
    .map((option) => option.label);
  if (resolved) {
    for (const value of chosen) {
      const text = value?.trim();
      if (text && !question.options?.some((option) => option.value === value)) {
        labels.push(text);
      }
    }
  }
  return labels.length > 0 ? labels.join(", ") : undefined;
};

// The HTML standard's valid email address (https://html.spec.whatwg.org/#valid-e-mail-address), as `type="email"`.
const EMAIL =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/;

const isDate = (text: string) => {
  const parts = DATE.exec(text);
  if (!parts) return false;
  const [year, month, day] = parts.slice(1).map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

const FORMATS: Record<NonNullable<Question["format"]>, [(text: string) => boolean, string]> = {
  email: [(text) => EMAIL.test(text), "Enter an email address"],
  uri: [(text) => URL.canParse(text), "Enter a full URL, like https://example.com"],
  date: [isDate, "Enter a date"],
  "date-time": [(text) => isDate(DATE_TIME.exec(text)?.[1] ?? ""), "Enter a date and time"],
};

const outside = (count: number, { min, max }: Question) =>
  (min !== undefined && count < min) || (max !== undefined && count > max);

// "3 to 50 characters", "at least 3 characters", "at most 50 characters" or "8 characters".
const bounds = ({ min, max }: Question, noun: (n: number) => string) =>
  min === undefined
    ? `at most ${noun(max as number)}`
    : max === undefined
      ? `at least ${noun(min)}`
      : min === max
        ? noun(min)
        : `${min} to ${noun(max)}`;

const characters = (n: number) => `${n} ${n === 1 ? "character" : "characters"}`;

const numberBounds = ({ min, max }: Question) =>
  min === undefined ? `of ${max} or less` : max === undefined ? `of ${min} or more` : `from ${min} to ${max}`;

/**
 * Why `answer` doesn't fit `question`, in words, or `undefined` when it fits or is empty. Lengths count code points,
 * as JSON Schema's `minLength` and `maxLength` do.
 */
export const answerError = (question: Question, answer: Answer): string | undefined => {
  if (question.kind === "boolean" || question.kind === "single" || !isAnswered(answer)) return undefined;
  if (question.kind === "multiple") {
    const count = Array.isArray(answer) ? answer.length : 1;
    return outside(count, question) ? `Choose ${bounds(question, String)}` : undefined;
  }
  const text = String(answer).trim();
  if (question.kind === "number") {
    const number = Number(text);
    if (!Number.isFinite(number)) return "Enter a number";
    if (question.integer && !Number.isInteger(number)) return "Enter a whole number";
    return outside(number, question)
      ? `Enter a ${question.integer ? "whole number" : "number"} ${numberBounds(question)}`
      : undefined;
  }
  const format = question.kind === "text" && question.format ? FORMATS[question.format] : undefined;
  if (format && !format[0](text)) return format[1];
  // Counted as typed, since that's what's sent.
  const length = [...String(answer)].length;
  return outside(length, question) ? `Use ${bounds(question, characters)}` : undefined;
};
