import { ModelSelector } from "@/components/ui/model-selector";
import { ClaudeLogo, GeminiLogo, GPTLogo, GrokLogo, MAILogo } from "./logos";

const models = [
  { id: "claude-opus-5.5", name: "Claude Opus 5.5", group: "Anthropic", icon: <ClaudeLogo /> },
  { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5", group: "Anthropic", icon: <ClaudeLogo /> },
  { id: "gpt-6.1-sol", name: "GPT-6.1 Sol", group: "OpenAI", icon: <GPTLogo /> },
  { id: "gpt-6.1-terra", name: "GPT-6.1 Terra", group: "OpenAI", icon: <GPTLogo /> },
  { id: "gemini-4-argon", name: "Gemini 4 Argon", group: "Google", icon: <GeminiLogo /> },
  { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", group: "Google", icon: <GeminiLogo /> },
  { id: "mai-code-2", name: "MAI Code 2", group: "Microsoft", icon: <MAILogo /> },
  { id: "grok-4.7", name: "Grok 4.7", group: "xAI", icon: <GrokLogo /> },
];

export default function ModelSelectorFavoritesExample() {
  return (
    <ModelSelector
      models={models}
      defaultValue="claude-sonnet-5.5"
      providerRail
      defaultFavorites={["claude-sonnet-5.5", "gpt-6.1-sol"]}
      defaultRecents={["gemini-4-argon"]}
    />
  );
}
