import type { Fact } from "@kind-ui/agent-ui/experimental/genui/facts";

export const facts: Fact[] = [
  { label: "Weight", value: "1.24 kg", hint: "With the battery in" },
  { label: "Battery life", value: "18 hours" },
  { label: "Display", value: "13.6 in, 2560 × 1664" },
  { label: "Ports", value: "2 × Thunderbolt 4, MagSafe 3" },
  { label: "Price", value: "$1,099", hint: "Before tax" },
];

export const nextFacts = {
  add: (current: Fact[]): Fact[] => [...current, { label: "Colors", value: "Midnight, Starlight, Silver" }],
  edit: (current: Fact[]): Fact[] =>
    current.map((fact, index) => (index === 1 ? { ...fact, value: "20 hours" } : fact)),
};
