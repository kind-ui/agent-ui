<script lang="ts">
export const variants = ["chat"];
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef } from "vue";
import { ChatComposer, ChatConversation } from "../../../../src/vue/ai-sdk-chat.js";
import { Notice } from "../../../../src/vue/notice.js";
import { type AcpFixture, connectFixture, signInMessage } from "../../shared/acp-chat.js";

defineProps<{ variant: string; params: URLSearchParams }>();

const fixture = shallowRef<AcpFixture>();
// The chat isn't reactive: count its changes so the sign-in state is read again.
const changes = shallowRef(0);
const signInError = shallowRef("");
let stop = () => {};
onMounted(() => {
  const connection = connectFixture();
  const unsubscribe = connection.chat.subscribe(() => changes.value++);
  fixture.value = connection;
  stop = () => {
    unsubscribe();
    connection.close();
  };
});
onBeforeUnmount(() => stop());

const signIn = async (id: string) => {
  signInError.value = "";
  try {
    await fixture.value?.chat.authenticate(id);
  } catch (error) {
    signInError.value = signInMessage(error);
  }
};
</script>

<template>
  <div v-if="fixture" class="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
    <Notice v-if="(changes, fixture.chat.authRequired)" variant="error" label="Sign in to the agent">
      {{ signInError || "Choose a sign-in method." }}
      <template #actions>
        <button
          v-for="method in fixture.chat.authMethods"
          :key="method.id"
          type="button"
          :disabled="(changes, fixture.chat.status === 'submitted')"
          @click="signIn(method.id)"
        >
          {{ method.name }}
        </button>
      </template>
    </Notice>
    <ChatConversation :chat="fixture.chat" branches />
    <ChatComposer :chat="fixture.chat" :disabled="(changes, fixture.chat.authRequired)" />
  </div>
</template>
