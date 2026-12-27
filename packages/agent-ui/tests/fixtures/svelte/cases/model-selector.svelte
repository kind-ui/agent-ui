<script module lang="ts">
  export const variants = [
    "all",
    "plain",
    "groups",
    "logos",
    "composer",
    "reduced",
    "refusing",
    "cost",
    "pinned",
    "sections",
    "large",
    "large-rail",
    "multiple",
  ];
</script>

<script lang="ts">
  import type { ChangeDetails } from "@ui-sdk/core";
  import { createLocalStorage } from "@ui-sdk/core";
  import { createRawSnippet, untrack } from "svelte";
  import {
    ModelSelector,
    ModelSelectorContent,
    ModelSelectorTrigger,
  } from "../../../../src/svelte/model-selector/index.js";
  import { Composer, ComposerInput, ComposerSubmit } from "../../../../src/svelte/composer/index.js";
  import { ReasoningEffort } from "../../../../src/svelte/reasoning-effort/index.js";
  import { expose } from "../../shared/expose.js";
  import {
    cloudModel,
    costModels,
    iconModels,
    levels,
    manyModels,
    modelActions,
    models,
    scopedModels,
    selectionHost,
  } from "../../shared/model-selector.js";

  let { variant, params }: { variant: string; params: URLSearchParams } = $props();

  const { host, record } = selectionHost();
  let count = $state(Number(untrack(() => params).get("models") ?? 1000));
  expose({ kindHost: host, kindModels: (next: number) => (count = next) });

  const refusing = $derived(variant === "refusing");
  const plain = $derived(variant === "plain");
  const motion = $derived(variant === "reduced" ? "reduced" : undefined);
  // svelte-ignore state_referenced_locally
  const storage =
    variant === "pinned" || variant === "sections"
      ? createLocalStorage("kind-models")
      : undefined;

  /** A logo's markup as an `svg` element. */
  const logo = (markup: string) => createRawSnippet(() => ({ render: () => markup }));
  const logoModels = iconModels(logo);
</script>

{#if variant === "multiple"}
  <ModelSelector id="model" models={scopedModels} multiple defaultValue={[cloudModel]} motion="none" />
{:else if variant === "pinned" || variant === "sections"}
  <div class="p-6">
    <ModelSelector
      id="model"
      models={logoModels}
      defaultValue="claude-sonnet-5.5"
      actions={modelActions}
      onAction={record("action")}
      providerRail={variant === "pinned"}
      {storage}
      defaultFavorites={["gpt-6.1-sol", "grok-4.7"]}
      defaultRecents={["gemini-3.8-flash"]}
      onValueChange={record("model")}
      onFavoritesChange={(favorites: string[], details: ChangeDetails<string>) =>
        record("favorites")(favorites.join(), details)}
    />
  </div>
{:else if variant === "large" || variant === "large-rail"}
  <div class="p-6">
    <ModelSelector
      id="model"
      models={manyModels(count)}
      defaultValue="model-1"
      providerRail={variant === "large-rail"}
      defaultFavorites={[]}
      onValueChange={record("model")}
    />
  </div>
{:else if variant === "cost"}
  <div class="p-6">
    <ModelSelector id="model" models={costModels} defaultValue="claude-sonnet-5.5" />
  </div>
{:else if variant === "composer"}
  <div class="p-4">
    <Composer aria-label="Message" onSubmit={() => undefined}>
      <ComposerInput aria-label="Prompt" placeholder="Ask anything"
      /><div style="grid-area: attach; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0">
        <ModelSelector id="model" models={logoModels} defaultValue="claude-sonnet-5.5"
        /><ReasoningEffort id="effort" {levels} defaultValue="medium" />
      </div
      ><ComposerSubmit />
    </Composer>
  </div>
{:else if variant === "logos"}
  <div class="flex flex-col gap-4 p-6">
    <ModelSelector
      id="model"
      models={logoModels}
      defaultValue="claude-sonnet-5.5"
      onValueChange={record("model")}
    /><div class="ps-32">
      <ModelSelector
        id="second"
        models={logoModels}
        defaultValue="mai-code-2"
        onValueChange={record("second")}
      />
    </div
    ><div class="ps-64">
      <ModelSelector id="third" models={logoModels} defaultValue="gpt-6-astra">
        <ModelSelectorTrigger id="mine"
        /><ModelSelectorContent />
      </ModelSelector>
    </div>
  </div>
{:else}
  <div class="flex flex-col gap-4 p-6">
    <p id="above">Above</p
    ><div id="toolbar" class="flex items-center gap-2">
      <ModelSelector
        id="model"
        {models}
        pages={variant === "groups" ? "groups" : undefined}
        {...refusing ? { value: "gpt-5" } : { defaultValue: "gpt-5" }}
        onValueChange={(value: string | null, details: ChangeDetails<string>) => {
          record("model")(value, details);
          if (refusing) details.cancel();
        }}
        {...plain
          ? {}
          : {
              actions: modelActions,
              onAction: (id: string, details: { reason: string; cancel(): void }) => {
                record("action")(id, details);
                if (refusing) details.cancel();
              },
            }}
        {motion}
      />{#if refusing}
        <ReasoningEffort
          id="effort"
          {levels}
          bind:value={() => "medium", () => {}}
          onValueChange={record("effort")}
          {motion}
        />
      {:else}
        <ReasoningEffort id="effort" {levels} defaultValue="medium" onValueChange={record("effort")} {motion} />
      {/if}<span id="beside"
      >Beside</span>
    </div>
  </div>
{/if}
