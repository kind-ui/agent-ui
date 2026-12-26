<script module lang="ts">
  export const variants = ["chat"];
</script>

<script lang="ts">
  import { ChatComposer, ChatConversation } from "../../../../src/svelte/ai-sdk-chat/index.js";
  import { Notice } from "../../../../src/svelte/notice/index.js";
  import { type AcpFixture, connectFixture, signInMessage } from "../../shared/acp-chat.js";

  let {}: { variant: string; params: URLSearchParams } = $props();

  let fixture = $state.raw<AcpFixture>();
  // The chat isn't reactive: count its changes so the sign-in state is read again.
  let changes = $state(0);
  let signInError = $state("");
  $effect(() => {
    const connection = connectFixture();
    const unsubscribe = connection.chat.subscribe(() => changes++);
    fixture = connection;
    return () => {
      unsubscribe();
      connection.close();
    };
  });
  const auth = $derived.by(() => {
    void changes;
    const chat = fixture?.chat;
    return {
      authRequired: chat?.authRequired ?? false,
      authMethods: chat?.authMethods ?? [],
      submitting: chat?.status === "submitted",
    };
  });

  const signIn = async (id: string) => {
    signInError = "";
    try {
      await fixture?.chat.authenticate(id);
    } catch (error) {
      signInError = signInMessage(error);
    }
  };
</script>

{#if fixture}
  <div class="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
    {#if auth.authRequired}
      <Notice variant="error" label="Sign in to the agent">
        {signInError || "Choose a sign-in method."}
        {#snippet actions()}{#each auth.authMethods as method (method.id)}<button
              type="button"
              disabled={auth.submitting}
              onclick={() => signIn(method.id)}>{method.name}</button
            >{/each}{/snippet}
      </Notice>
    {/if}
    <ChatConversation chat={fixture.chat} branches />
    <ChatComposer chat={fixture.chat} disabled={auth.authRequired} />
  </div>
{/if}
