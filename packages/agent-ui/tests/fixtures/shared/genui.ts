import type { SurfaceAction, SurfaceData } from "@kind-ui/agent-ui/genui/surface";

// Generative UI fixtures: A2UI's 43 basic examples, and the surfaces the specs drive through `window.kindGenui`.

const files = import.meta.glob<{ messages: unknown[] }>("../a2ui/catalogs/basic/v1/examples/*.json", {
  eager: true,
  import: "default",
});

/** Each basic example's messages, by file name. */
export const examples: Record<string, readonly unknown[]> = Object.fromEntries(
  Object.entries(files).map(([path, file]) => [
    path.slice(path.lastIndexOf("/") + 1, -".json".length),
    file.messages,
  ]),
);
export const exampleNames = Object.keys(examples).sort();

type Envelope = Record<string, Record<string, unknown> & { surfaceId: string }>;

/**
 * An example's messages as a stream delivers them: the surface first, then one component per `updateComponents`,
 * then its data, so every step adds one node at most and bound values start empty.
 */
export function streamOf(messages: readonly unknown[]): unknown[] {
  return (messages as Envelope[]).flatMap((message): unknown[] => {
    const create = message.createSurface;
    if (create) {
      const { components, dataModel, ...surface } = create as { components?: unknown[]; dataModel?: unknown };
      const head = [{ version: "1.0", createSurface: surface }];
      const parts = (components ?? []).map((component) => ({
        version: "1.0",
        updateComponents: {
          surfaceId: (surface as { surfaceId: string }).surfaceId,
          components: [component],
        },
      }));
      const data =
        dataModel === undefined
          ? []
          : [
              {
                version: "1.0",
                updateDataModel: {
                  surfaceId: (surface as { surfaceId: string }).surfaceId,
                  path: "/",
                  value: dataModel,
                },
              },
            ];
      return [...head, ...parts, ...data];
    }
    const update = message.updateComponents as { surfaceId: string; components: unknown[] } | undefined;
    if (update)
      return update.components.map((component) => ({
        version: "1.0",
        updateComponents: { surfaceId: update.surfaceId, components: [component] },
      }));
    return [message];
  });
}

const BASIC = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";
const create = (surfaceId: string, components: unknown[], dataModel?: unknown) => ({
  version: "1.0",
  createSurface: { surfaceId, catalogId: BASIC, components, ...(dataModel !== undefined && { dataModel }) },
});

/** A template list of `count` rows, each a Text bound to its item, as a long result list streams. */
export const rows = (count: number): SurfaceData => ({
  surfaceId: "rows",
  messages: [
    create(
      "rows",
      [
        { id: "root", component: "Column", children: { componentId: "row", path: "/items" } },
        { id: "row", component: "Row", children: ["name", "price"] },
        { id: "name", component: "Text", text: { "@path": "name" }, weight: 1 },
        {
          id: "price",
          component: "Text",
          text: { "@call": "formatCurrency", args: { value: { "@path": "price" }, currency: "USD" } },
        },
      ],
      { items: Array.from({ length: count }, (_, i) => ({ name: `Item ${i + 1}`, price: 10 + i })) },
    ),
  ],
});

export const updateRow = (data: SurfaceData, index: number, name: string): SurfaceData => ({
  ...data,
  messages: [
    ...data.messages,
    { version: "1.0", updateDataModel: { surfaceId: "rows", path: `/items/${index}/name`, value: name } },
  ],
});

/** A booking form with every field block and a button whose event carries the fields' values. */
export const booking: SurfaceData = {
  surfaceId: "booking",
  messages: [
    create(
      "booking",
      [
        { id: "root", component: "Card", child: "form" },
        {
          id: "form",
          component: "Column",
          children: ["title", "name", "email", "guests", "seating", "extras", "terms", "book"],
        },
        { id: "title", component: "Text", text: "## Book a table" },
        { id: "name", component: "TextField", label: "Name", value: { "@path": "/name" } },
        {
          id: "email",
          component: "TextField",
          label: "Email",
          value: { "@path": "/email" },
          "@checks": [
            {
              condition: { "@call": "email", args: { value: { "@path": "/email" } } },
              message: "Enter an email address",
            },
          ],
        },
        {
          id: "guests",
          component: "Slider",
          label: "Guests",
          value: { "@path": "/guests" },
          min: 1,
          max: 8,
          steps: 7,
        },
        {
          id: "seating",
          component: "ChoicePicker",
          label: "Seating",
          options: [
            { label: "Inside", value: "inside" },
            { label: "Terrace", value: "terrace" },
          ],
          value: { "@path": "/seating" },
        },
        {
          id: "extras",
          component: "ChoicePicker",
          label: "Extras",
          variant: "multipleSelection",
          displayStyle: "chips",
          options: [
            { label: "High chair", value: "chair" },
            { label: "Birthday", value: "birthday" },
            { label: "Quiet corner", value: "quiet" },
          ],
          value: { "@path": "/extras" },
        },
        { id: "terms", component: "CheckBox", label: "Text me a reminder", value: { "@path": "/remind" } },
        { id: "book_label", component: "Text", text: "Book" },
        {
          id: "book",
          component: "Button",
          variant: "primary",
          child: "book_label",
          "@checks": [
            {
              condition: { "@call": "required", args: { value: { "@path": "/name" } } },
              message: "Add a name",
            },
          ],
          action: {
            event: {
              name: "book",
              userMessage: "Book the table",
              context: {
                name: { "@path": "/name" },
                email: { "@path": "/email" },
                guests: { "@path": "/guests" },
                seating: { "@path": "/seating" },
                extras: { "@path": "/extras" },
                remind: { "@path": "/remind" },
              },
            },
          },
        },
      ],
      { name: "", email: "", guests: 2, seating: ["inside"], extras: [], remind: false },
    ),
  ],
};

/**
 * Records each action, and settles or fails the call it's waiting on when a spec says so. `agent` is the host the
 * agent conformance helpers read (`tests/browser/agent-conformance.ts`).
 */
export function actionHost() {
  const actions: { action: SurfaceAction; source: string }[] = [];
  const agent = {
    permit: true,
    refuse: false,
    confirm: (_on: boolean) => {},
    changes: [] as string[],
    calls: [] as string[],
    sources: [] as string[],
  };
  let settle: { resolve(): void; reject(error: Error): void } | undefined;
  const onAction = (action: SurfaceAction, details: { source: string }) => {
    actions.push({ action, source: details.source });
    agent.calls.push(`${action.name}:${JSON.stringify(action.context)}`);
    agent.sources.push(`${action.name}:${details.source}`);
    return new Promise<void>((resolve, reject) => {
      settle = { resolve, reject };
    });
  };
  return {
    onAction,
    agent,
    handle: {
      actions,
      resolve: () => settle?.resolve(),
      fail: () => settle?.reject(new Error("The turn failed")),
    },
  };
}

/** What a surface reported, for the conformance specs. */
export const messagesRecord = () => ({
  actions: [] as SurfaceAction[],
  errors: [] as { code: string; message: string }[],
  opened: [] as string[],
});

const KIND = "https://kindui.dev/a2ui/v1/catalog.json";

/**
 * A basic surface holding Kind blocks: a Facts, a Table bound to data, and a Facts whose second item is null, which
 * shows its error in its place while the blocks around it render.
 */
export const mixed: SurfaceData = {
  surfaceId: "mixed",
  messages: [
    create(
      "mixed",
      [
        { id: "root", component: "Column", children: ["title", "specs", "runs", "broken", "after"] },
        { id: "title", component: "Text", text: "## Laptop and test runs" },
        {
          id: "specs",
          "@catalogId": KIND,
          component: "Facts",
          columns: 2,
          items: [
            { label: "Weight", value: "1.24 kg", hint: "With the battery in" },
            { label: "Memory", value: "16 GB" },
          ],
        },
        {
          id: "runs",
          "@catalogId": KIND,
          component: "Table",
          caption: "Test runs",
          columns: [
            { key: "suite", label: "Suite" },
            { key: "tests", label: "Tests", type: "number" },
          ],
          rows: { "@path": "/runs" },
        },
        {
          id: "broken",
          "@catalogId": KIND,
          component: "Facts",
          items: [{ label: "Fine", value: "Yes" }, null],
        },
        { id: "after", component: "Text", text: "Still here", variant: "caption" },
      ],
      {
        runs: [
          { suite: "unit", tests: 412 },
          { suite: "browser", tests: 96 },
        ],
      },
    ),
  ],
};
