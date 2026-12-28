import type { ModelOption } from "@kind-ui/agent-ui";
import { modelSelectorKey } from "@kind-ui/agent-ui/core";
import { logos } from "./model-logos.js";

export const models: ModelOption[] = [
  { id: "gpt-5", name: "GPT-5", group: "OpenAI", description: "Deep reasoning" },
  { id: "gpt-5-mini", name: "GPT-5 mini", group: "OpenAI" },
  { id: "sonnet-4", name: "Sonnet 4", group: "Anthropic", description: "Fast and capable" },
  { id: "opus-4", name: "Opus 4", group: "Anthropic", disabled: true },
  { id: "gemini-pro", name: "Gemini 2.5 Pro with a very long name", group: "Google" },
];

export const scopedModels = [
  { provider: "cloud", id: "shared", name: "Cloud model", capabilities: "Vision" },
  { provider: "local", id: "shared", name: "Local model" },
  { provider: "cloud", id: "restricted", name: "Restricted", disabledReason: "Requires a paid plan" },
];
export const cloudModel = modelSelectorKey({ provider: "cloud", id: "shared" });

/** An image URL for a logo, as a host that serves its icons as files passes them. */
export const logoUrl = (markup: string) => `data:image/svg+xml,${encodeURIComponent(markup)}`;

/**
 * Models with logos, each made into an element by `toIcon`, but for MAI's and Gemini's, image URLs (their colors
 * are their own, since an image can't take `currentColor`, and Gemini's gradient ids would repeat in every copy), and
 * one model without an icon. None has a description, so every row is one line.
 */
export const iconModels = <Icon>(toIcon: (markup: string) => Icon): ModelOption<Icon | string>[] => [
  { id: "claude-opus-5.5", name: "Claude Opus 5.5", group: "Anthropic", icon: toIcon(logos.claude) },
  { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5", group: "Anthropic", icon: toIcon(logos.claude) },
  { id: "gpt-6.1-sol", name: "GPT-6.1 Sol", group: "OpenAI", icon: toIcon(logos.openai) },
  { id: "gpt-6-astra", name: "GPT-6 Astra", group: "OpenAI", icon: toIcon(logos.openai) },
  { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", group: "OpenAI", icon: toIcon(logos.openai) },
  { id: "gpt-6.1-terra", name: "GPT-6.1 Terra", group: "OpenAI", icon: toIcon(logos.openai) },
  { id: "mai-code-2", name: "MAI Code 2", group: "Microsoft", icon: logoUrl(logos.microsoft) },
  { id: "gemini-4-argon", name: "Gemini 4 Argon", group: "Google", icon: logoUrl(logos.gemini) },
  { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", group: "Google", icon: logoUrl(logos.gemini) },
  { id: "grok-4.7", name: "Grok 4.7", group: "xAI", icon: toIcon(logos.grok) },
  { id: "local", name: "Local model", group: "Other" },
];

export const modelActions = [{ id: "more", label: "More models" }];

export const levels = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export function selectionHost() {
  const changes: { component: string; value: string | string[] | null; reason: string }[] = [];
  const record = (component: string) => (value: string | string[] | null, details: { reason: string }) =>
    changes.push({ component, value, reason: details.reason });
  return { host: { changes }, record };
}

/** `count` models across four providers, to check the list past the size where it renders only what's in view. */
export const manyModels = (count: number): ModelOption[] =>
  Array.from({ length: count }, (_, index) => {
    const group = ["Anthropic", "OpenAI", "Google", "Mistral"][index % 4] as string;
    return {
      id: `model-${index + 1}`,
      name: `${group} model ${index + 1}`,
      group,
      ...(index % 10 === 0 ? { description: "Long context" } : {}),
    };
  });

/** Models with a relative cost at the end of each row (Wave 7 spec §15). */
export const costModels: ModelOption[] = [
  { id: "claude-opus-5.5", name: "Claude Opus 5.5", group: "Anthropic", cost: "3×" },
  { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5", group: "Anthropic", cost: "1×" },
  {
    id: "claude-haiku-5.5",
    name: "Claude Haiku 5.5",
    group: "Anthropic",
    description: "Fast, for small edits",
    cost: "0.3×",
  },
  { id: "gpt-6.2-sol", name: "GPT-6.2 Sol", group: "OpenAI", cost: "1×" },
  { id: "gpt-6-luna", name: "GPT-6 Luna", group: "OpenAI", cost: "Free" },
];
