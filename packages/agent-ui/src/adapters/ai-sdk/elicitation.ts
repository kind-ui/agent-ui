import type { Answers, Question, QuestionOption } from "../../types/index.js";

/** An MCP elicitation request's `params`, as `@ai-sdk/mcp`'s `onElicitationRequest` hands them over. */
export interface ElicitationParams {
  message: string;
  requestedSchema: unknown;
}

/** An elicitation form as Question takes it: spread it onto Question. */
export interface ElicitationForm {
  /** The request's `message`. */
  description: string;
  questions: Question[];
  /** Each field's `default`, which clients should fill in. */
  defaultValue: Answers;
}

/** The answers as an elicitation result's `content`: strings, numbers, booleans and lists of strings. */
export type ElicitationContent = Record<string, string | number | boolean | string[]>;

type Schema = Record<string, unknown>;

const isSchema = (value: unknown): value is Schema =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const count = (value: unknown) =>
  Number.isInteger(value) && (value as number) >= 0 ? (value as number) : undefined;
const finite = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
const FORMATS = new Set(["email", "uri", "date", "date-time"]);

// `enum` (values as labels) or `oneOf`/`anyOf` of `{ const, title }`, the spec's titled form.
const optionsOf = (schema: Schema): QuestionOption[] | undefined => {
  if (Array.isArray(schema.enum) && schema.enum.every((value) => typeof value === "string"))
    return schema.enum.map((value) => ({ value, label: value }));
  const titled = schema.oneOf ?? schema.anyOf;
  if (!Array.isArray(titled)) return undefined;
  const options = titled.map((entry) =>
    isSchema(entry) && typeof entry.const === "string"
      ? { value: entry.const, label: typeof entry.title === "string" ? entry.title : entry.const }
      : undefined,
  );
  return options.every(Boolean) ? (options as QuestionOption[]) : undefined;
};

// A date and time field shows local time, `YYYY-MM-DDTHH:mm`, as `datetime-local` does.
const pad = (n: number) => String(n).padStart(2, "0");
const toLocal = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** A field as a question, and its default as an answer, or `undefined` for a field outside the spec's subset. */
const field = (
  id: string,
  schema: unknown,
): { question: Question; answer?: string | string[] } | undefined => {
  if (!isSchema(schema)) return undefined;
  const base = {
    id,
    prompt: typeof schema.title === "string" && schema.title ? schema.title : id,
    ...(typeof schema.description === "string" && schema.description && { description: schema.description }),
  };
  const fallback = schema.default;
  const bounds = (min: number | undefined, max: number | undefined) =>
    min !== undefined && max !== undefined && min > max
      ? undefined
      : { ...(min !== undefined && { min }), ...(max !== undefined && { max }) };
  switch (schema.type) {
    case "boolean":
      return {
        question: { ...base, kind: "boolean" },
        ...(typeof fallback === "boolean" && { answer: String(fallback) }),
      };
    case "number":
    case "integer": {
      const range = bounds(finite(schema.minimum), finite(schema.maximum));
      if (!range) return undefined;
      return {
        question: { ...base, kind: "number", ...range, ...(schema.type === "integer" && { integer: true }) },
        ...(finite(fallback) !== undefined && { answer: String(fallback) }),
      };
    }
    case "array": {
      const options =
        isSchema(schema.items) && schema.items.type !== "object" ? optionsOf(schema.items) : undefined;
      const range = bounds(count(schema.minItems), count(schema.maxItems));
      if (!options?.length || !range) return undefined;
      const values = new Set(options.map((option) => option.value));
      const chosen = Array.isArray(fallback) ? fallback.filter((value) => values.has(value)) : [];
      return {
        question: { ...base, kind: "multiple", options, ...range },
        ...(chosen.length > 0 && { answer: chosen }),
      };
    }
    case "string": {
      const options = optionsOf(schema);
      if (options) {
        if (options.length === 0) return undefined;
        const known = options.some((option) => option.value === fallback);
        return {
          question: { ...base, kind: "single", options },
          ...(known && { answer: fallback as string }),
        };
      }
      const format = schema.format;
      if (format !== undefined && !FORMATS.has(format as string)) return undefined;
      const range = bounds(count(schema.minLength), count(schema.maxLength));
      if (!range) return undefined;
      const answer =
        typeof fallback !== "string" ? undefined : format === "date-time" ? toLocal(fallback) : fallback;
      return {
        question: {
          ...base,
          kind: "text",
          ...range,
          ...(typeof format === "string" && { format: format as NonNullable<Question["format"]> }),
        },
        ...(answer !== undefined && { answer }),
      };
    }
    default:
      return undefined;
  }
};

/**
 * Question's props for an MCP elicitation request in form mode (specification 2026-07-28): a question per property of
 * `requestedSchema`, in order, with its `title`, `description`, bounds and `default`. Returns `undefined` for a schema
 * outside the spec's flat subset (nested objects, other formats, impossible bounds): answer such a request
 * `{ action: "cancel" }`. A form never asks for a secret: the spec sends those to a URL instead.
 */
export const elicitationForm = ({
  message,
  requestedSchema,
}: ElicitationParams): ElicitationForm | undefined => {
  if (
    !isSchema(requestedSchema) ||
    requestedSchema.type !== "object" ||
    !isSchema(requestedSchema.properties)
  )
    return undefined;
  const required = new Set(Array.isArray(requestedSchema.required) ? requestedSchema.required : []);
  const questions: Question[] = [];
  const defaultValue: Answers = {};
  for (const [id, schema] of Object.entries(requestedSchema.properties)) {
    const parsed = field(id, schema);
    if (!parsed) return undefined;
    questions.push(required.has(id) ? { ...parsed.question, required: true } : parsed.question);
    if (parsed.answer !== undefined) defaultValue[id] = parsed.answer;
  }
  return { description: message, questions, defaultValue };
};

/**
 * Question's answers as an `accept` result's `content`: numbers and yes-or-no answers as JSON values, a date and time
 * in UTC, and empty optional answers left out. A yes-or-no question always has one: unset is `false`.
 */
export const elicitationContent = (questions: readonly Question[], answers: Answers): ElicitationContent => {
  const content: ElicitationContent = {};
  for (const question of questions) {
    const answer = Object.hasOwn(answers, question.id) ? answers[question.id] : undefined;
    if (question.kind === "boolean") {
      content[question.id] = answer === "true";
      continue;
    }
    if (answer === undefined || (Array.isArray(answer) ? answer.length === 0 : answer.trim() === ""))
      continue;
    if (Array.isArray(answer)) content[question.id] = answer;
    else if (question.kind === "number") content[question.id] = Number(answer);
    else if (question.format === "date-time") content[question.id] = new Date(answer).toISOString();
    else content[question.id] = answer;
  }
  return content;
};
