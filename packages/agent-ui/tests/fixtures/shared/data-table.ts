import type { DataTableColumn, DataTableRow } from "@kind-ui/agent-ui/experimental/genui/data-table";

export const deployColumns: DataTableColumn[] = [
  { key: "service", label: "Service" },
  { key: "region", label: "Region" },
  { key: "requests", label: "Requests", type: "number" },
  { key: "cost", label: "Cost", type: "number", format: { style: "currency", currency: "USD" } },
  { key: "deployed", label: "Deployed", type: "date" },
  { key: "logs", label: "Logs", type: "link" },
];

export const deployRows: DataTableRow[] = [
  {
    service: "api",
    region: "us-east-1",
    requests: 1284000,
    cost: 412.5,
    deployed: "2026-12-18T09:41:00Z",
    logs: "https://logs.example.com/api",
  },
  {
    service: "web",
    region: "eu-west-1",
    requests: 98200,
    cost: 38.2,
    deployed: "2026-12-02",
    logs: { text: "web logs", href: "https://logs.example.com/web" },
  },
  {
    service: "worker",
    region: "us-east-1",
    requests: 4410,
    cost: null,
    deployed: "2026-11-27",
    logs: "javascript:alert(1)",
  },
  {
    service: "billing",
    region: "ap-south-1",
    requests: 311000,
    cost: 96,
    deployed: "2026-12-19T22:05:00Z",
    logs: "https://logs.example.com/billing",
  },
];

/** A comparison: the items being compared are the columns, and what they're compared on the rows. */
export const planColumns: DataTableColumn[] = [
  { key: "feature", label: "Feature" },
  { key: "starter", label: "Starter" },
  { key: "team", label: "Team" },
  { key: "enterprise", label: "Enterprise" },
];

export const planRows: DataTableRow[] = [
  { feature: "Seats", starter: "1", team: "Up to 20", enterprise: "Unlimited" },
  { feature: "Price per seat", starter: "Free", team: "$24", enterprise: "Custom" },
  { feature: "Audit log", starter: "No", team: "30 days", enterprise: "1 year" },
  { feature: "Single sign-on", starter: "No", team: "No", enterprise: "Yes" },
];

export const streamColumns: DataTableColumn[] = [
  { key: "id", label: "Run" },
  { key: "suite", label: "Suite" },
  { key: "tests", label: "Tests", type: "number" },
  { key: "seconds", label: "Seconds", type: "number" },
];

export const streamRow = (index: number): DataTableRow => ({
  id: `run-${index + 1}`,
  suite: ["unit", "browser", "types"][index % 3],
  tests: 100 + ((index * 37) % 400),
  seconds: Math.round(((index * 53) % 900) / 10) / 10,
});

export const streamRows = (count: number): DataTableRow[] =>
  Array.from({ length: count }, (_, index) => streamRow(index));
