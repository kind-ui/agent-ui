import type { DataTableColumn, DataTableRow } from "@kind-ui/agent-ui/experimental/genui/data-table";

export const columns: DataTableColumn[] = [
  { key: "service", label: "Service" },
  { key: "region", label: "Region" },
  { key: "requests", label: "Requests", type: "number" },
  { key: "cost", label: "Cost", type: "number", format: { style: "currency", currency: "USD" } },
  { key: "deployed", label: "Deployed", type: "date" },
  { key: "logs", label: "Logs", type: "link" },
];

export const rows: DataTableRow[] = [
  {
    service: "api",
    region: "us-east-1",
    requests: 1284000,
    cost: 412.5,
    deployed: "2026-12-18",
    logs: { text: "api logs", href: "https://example.com/logs/api" },
  },
  {
    service: "web",
    region: "eu-west-1",
    requests: 98200,
    cost: 38.2,
    deployed: "2026-12-02",
    logs: { text: "web logs", href: "https://example.com/logs/web" },
  },
  {
    service: "worker",
    region: "us-east-1",
    requests: 4410,
    cost: 12.75,
    deployed: "2026-11-27",
    logs: { text: "worker logs", href: "https://example.com/logs/worker" },
  },
  {
    service: "billing",
    region: "ap-south-1",
    requests: 311000,
    cost: 96,
    deployed: "2026-12-19",
    logs: { text: "billing logs", href: "https://example.com/logs/billing" },
  },
];

export const planColumns: DataTableColumn[] = [
  { key: "feature", label: "Feature" },
  { key: "starter", label: "Starter" },
  { key: "team", label: "Team" },
  { key: "enterprise", label: "Enterprise" },
];

export const planRows: DataTableRow[] = [
  { feature: "Seats", starter: "1", team: "Up to 20", enterprise: "Unlimited" },
  { feature: "Price per seat", starter: "Free", team: "$24 a month", enterprise: "Custom" },
  { feature: "Audit log", starter: "None", team: "30 days", enterprise: "1 year" },
  { feature: "Single sign-on", starter: "No", team: "No", enterprise: "Yes" },
];
