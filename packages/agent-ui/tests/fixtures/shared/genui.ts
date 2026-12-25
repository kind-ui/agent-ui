import type { SurfaceAction, SurfaceData } from "@kind-ui/agent-ui/experimental/genui/surface";

const files = import.meta.glob<{ messages: unknown[] }>("../a2ui/catalogs/basic/v1/examples/*.json", {
  eager: true,
  import: "default",
});

export const examples: Record<string, readonly unknown[]> = Object.fromEntries(
  Object.entries(files).map(([path, file]) => [
    path.slice(path.lastIndexOf("/") + 1, -".json".length),
    file.messages,
  ]),
);
export const exampleNames = Object.keys(examples).sort();

type Envelope = Record<string, Record<string, unknown> & { surfaceId: string }>;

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

export const messagesRecord = () => ({
  actions: [] as SurfaceAction[],
  errors: [] as { code: string; message: string }[],
  opened: [] as string[],
});

const KIND = "https://kindui.dev/a2ui/v1/catalog.json";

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

const text = (id: string, text: string, variant?: "caption") => ({
  id,
  component: "Text",
  text,
  ...(variant && { variant }),
});
const button = (id: string, label: string, variant?: "primary" | "borderless") => [
  text(`${id}_label`, label),
  {
    id,
    component: "Button",
    child: `${id}_label`,
    action: { event: { name: id } },
    ...(variant && { variant }),
  },
];

export const designs: Record<string, SurfaceData> = {
  "multi-step": {
    messages: [
      create(
        "multi_step",
        [
          { id: "root", component: "Card", child: "column" },
          { id: "column", component: "Column", children: ["head", "fields", "actions"] },
          { id: "head", component: "Column", children: ["step", "title", "detail"] },
          text("step", "Step 2 of 3", "caption"),
          text("title", "## Your details"),
          text("detail", "We send the confirmation to this address.", "caption"),
          { id: "fields", component: "Column", children: ["name", "email", "party", "notes"] },
          { id: "name", component: "TextField", label: "Full name", value: { "@path": "/name" } },
          { id: "email", component: "TextField", label: "Email", value: { "@path": "/email" } },
          {
            id: "party",
            component: "ChoicePicker",
            label: "Party size",
            displayStyle: "chips",
            options: ["2", "3", "4", "5+"].map((label) => ({ label, value: label })),
            value: { "@path": "/party" },
          },
          {
            id: "notes",
            component: "TextField",
            label: "Notes for the restaurant",
            variant: "longText",
            placeholder: "Allergies, high chair, a quiet table",
            value: { "@path": "/notes" },
          },
          { id: "actions", component: "Row", children: ["back", "next"], justify: "spaceBetween" },
          ...button("back", "Back", "borderless"),
          ...button("next", "Continue", "primary"),
        ],
        { name: "Maya Okafor", email: "maya@northwind.example", party: ["4"], notes: "" },
      ),
    ],
  },
  "comparison-table": {
    messages: [
      create("comparison_table", [
        { id: "root", component: "Card", child: "column" },
        { id: "column", component: "Column", children: ["head", "plans", "actions"] },
        { id: "head", component: "Column", children: ["title", "detail"] },
        text("title", "## Which plan fits a 12-person team"),
        text("detail", "Prices per seat, billed yearly.", "caption"),
        {
          id: "plans",
          "@catalogId": KIND,
          component: "Table",
          caption: "Plans",
          columns: [
            { key: "feature", label: "Feature" },
            { key: "starter", label: "Starter" },
            { key: "team", label: "Team" },
            { key: "enterprise", label: "Enterprise" },
          ],
          rows: [
            { feature: "Seats", starter: "1", team: "Up to 20", enterprise: "Unlimited" },
            { feature: "Price per seat", starter: "Free", team: "$24", enterprise: "Custom" },
            { feature: "Audit log", starter: "No", team: "30 days", enterprise: "1 year" },
            { feature: "Single sign-on", starter: "No", team: "No", enterprise: "Yes" },
          ],
        },
        { id: "actions", component: "Row", children: ["choose", "compare"] },
        ...button("choose", "Choose Team"),
        ...button("compare", "Compare all plans"),
      ]),
    ],
  },
  "facts-card": {
    messages: [
      create("facts_card", [
        { id: "root", component: "Card", child: "column" },
        { id: "column", component: "Column", children: ["head", "specs", "actions"] },
        { id: "head", component: "Column", children: ["title", "detail"] },
        text("title", "## Ultralight laptop, 13-inch"),
        text("detail", "8 cores, 16 GB, 512 GB", "caption"),
        {
          id: "specs",
          "@catalogId": KIND,
          component: "Facts",
          columns: 2,
          items: [
            { label: "Weight", value: "1.24 kg", hint: "With the battery in" },
            { label: "Battery life", value: "18 hours" },
            { label: "Display", value: "13.6 in, 2560 × 1664" },
            { label: "Ports", value: "2 × USB-C, 1 × HDMI, headphones" },
            { label: "Price", value: "$1,099", hint: "Before tax" },
          ],
        },
        { id: "actions", component: "Row", children: ["add", "compare"] },
        ...button("add", "Add to cart"),
        ...button("compare", "Compare"),
      ]),
    ],
  },
  "wrapped-buttons": {
    messages: [
      create("wrapped_buttons", [
        { id: "root", component: "Card", child: "column" },
        { id: "column", component: "Column", children: ["title", "note", "steps", "actions"] },
        text("title", "## Move the project to another workspace"),
        { id: "note", component: "Row", children: ["note_text", "undo", "details"], justify: "spaceBetween" },
        text("note_text", "Maya moved it to Archive on Tuesday."),
        ...button("undo", "Undo"),
        ...button("details", "See the details"),
        { id: "steps", component: "Row", children: ["earlier", "review"] },
        ...button("earlier", "Choose another workspace", "borderless"),
        ...button("review", "Review who gets access"),
        { id: "actions", component: "Row", children: ["move", "copy", "ask"] },
        ...button("move", "Move to Northwind"),
        ...button("copy", "Make a copy instead"),
        ...button("ask", "Ask an owner to approve it"),
      ]),
    ],
  },
  "aligned-buttons": {
    messages: [
      create("aligned_buttons", [
        { id: "root", component: "Column", children: ["transport", "actions"] },
        { id: "transport", component: "Row", children: ["prev", "play", "next"] },
        ...[
          ["prev", "skipPrevious"],
          ["play", "play"],
          ["next", "skipNext"],
        ].flatMap(([id, name]) => [
          { id, component: "Button", child: `${id}_icon` },
          { id: `${id}_icon`, component: "Icon", name },
        ]),
        { id: "actions", component: "Row", children: ["save", "share", "close"], justify: "end" },
        ...button("save", "Save"),
        ...button("share", "Share"),
        ...button("close", "Close"),
      ]),
    ],
  },
};
