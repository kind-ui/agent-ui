import assert from "node:assert/strict";
import { test } from "node:test";
import { ElicitationRequestSchema, ElicitResultSchema } from "@ai-sdk/mcp";
import { elicitationContent, elicitationForm } from "@kind-ui/agent-ui/adapters/ai-sdk";

// The specification's own example (2026-07-28, "Structured Data Request"), parsed as `@ai-sdk/mcp` reads it.
const request = ElicitationRequestSchema.parse({
  method: "elicitation/create",
  params: {
    mode: "form",
    message: "Please provide your contact information",
    requestedSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Your full name" },
        email: { type: "string", format: "email", description: "Your email address" },
        age: { type: "number", minimum: 18, description: "Your age" },
      },
      required: ["name", "email"],
    },
  },
});

test("elicitationForm turns the spec's example into questions, and its answers into a valid result", () => {
  const form = elicitationForm(request.params);
  assert.deepEqual(form, {
    description: "Please provide your contact information",
    questions: [
      { id: "name", prompt: "name", description: "Your full name", kind: "text", required: true },
      {
        id: "email",
        prompt: "email",
        description: "Your email address",
        kind: "text",
        format: "email",
        required: true,
      },
      { id: "age", prompt: "age", description: "Your age", kind: "number", min: 18 },
    ],
    defaultValue: {},
  });
  const content = elicitationContent(form.questions, {
    name: "Monalisa Octocat",
    email: "octocat@github.com",
    age: "30",
  });
  assert.deepEqual(ElicitResultSchema.parse({ action: "accept", content }).content, {
    name: "Monalisa Octocat",
    email: "octocat@github.com",
    age: 30,
  });
});

test("enums, titled enums, multi-select, booleans and integers keep their titles, bounds and defaults", () => {
  const form = elicitationForm({
    message: "Settings",
    requestedSchema: {
      type: "object",
      properties: {
        color: { type: "string", title: "Color", enum: ["Red", "Green"], default: "Green" },
        hex: {
          type: "string",
          oneOf: [
            { const: "#f00", title: "Red" },
            { const: "#0f0", title: "Green" },
          ],
          default: "#00f",
        },
        tags: {
          type: "array",
          minItems: 1,
          maxItems: 2,
          items: {
            anyOf: [
              { const: "a", title: "A" },
              { const: "b", title: "B" },
            ],
          },
          default: ["a", "z"],
        },
        notify: { type: "boolean", default: true },
        seats: { type: "integer", minimum: 1, maximum: 9, default: 3 },
        code: { type: "string", minLength: 4, maxLength: 4 },
      },
    },
  });
  assert.deepEqual(
    form.questions.map(({ id, kind, min, max, integer, options }) => ({
      id,
      kind,
      min,
      max,
      integer,
      options,
    })),
    [
      {
        id: "color",
        kind: "single",
        min: undefined,
        max: undefined,
        integer: undefined,
        options: [
          { value: "Red", label: "Red" },
          { value: "Green", label: "Green" },
        ],
      },
      {
        id: "hex",
        kind: "single",
        min: undefined,
        max: undefined,
        integer: undefined,
        options: [
          { value: "#f00", label: "Red" },
          { value: "#0f0", label: "Green" },
        ],
      },
      {
        id: "tags",
        kind: "multiple",
        min: 1,
        max: 2,
        integer: undefined,
        options: [
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ],
      },
      {
        id: "notify",
        kind: "boolean",
        min: undefined,
        max: undefined,
        integer: undefined,
        options: undefined,
      },
      { id: "seats", kind: "number", min: 1, max: 9, integer: true, options: undefined },
      { id: "code", kind: "text", min: 4, max: 4, integer: undefined, options: undefined },
    ],
  );
  // A default that isn't an option is left out, as an answer the form couldn't show.
  assert.deepEqual(form.defaultValue, { color: "Green", tags: ["a"], notify: "true", seats: "3" });
  const content = elicitationContent(form.questions, { ...form.defaultValue, code: "" });
  assert.deepEqual(ElicitResultSchema.parse({ action: "accept", content }).content, {
    color: "Green",
    tags: ["a"],
    notify: true,
    seats: 3,
  });
});

test("an unset yes-or-no answer is false, and a date and time goes back in UTC", () => {
  const form = elicitationForm({
    message: "When?",
    requestedSchema: {
      type: "object",
      properties: {
        at: { type: "string", format: "date-time", default: "2026-12-18T17:30:00Z" },
        remind: { type: "boolean" },
      },
    },
  });
  const local = form.defaultValue.at;
  assert.match(local, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  assert.deepEqual(elicitationContent(form.questions, { at: local }), {
    at: "2026-12-18T17:30:00.000Z",
    remind: false,
  });
});

test("a schema outside the spec's subset gives no form, to answer with cancel", () => {
  const form = (properties) =>
    elicitationForm({ message: "", requestedSchema: { type: "object", properties } });
  assert.equal(form({ nested: { type: "object", properties: {} } }), undefined);
  assert.equal(form({ phone: { type: "string", format: "phone" } }), undefined);
  assert.equal(form({ n: { type: "number", minimum: 5, maximum: 1 } }), undefined);
  assert.equal(form({ list: { type: "array", items: { type: "string" } } }), undefined);
  assert.equal(elicitationForm({ message: "", requestedSchema: { type: "string" } }), undefined);
  assert.equal(ElicitResultSchema.parse({ action: "cancel" }).action, "cancel");
});
