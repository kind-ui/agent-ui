<script setup lang="ts">
import { Toaster, toast } from "@/components/ui/vue/toaster";

const link = "https://example.com/chats/billing-export-retries";

const copy = () =>
  navigator.clipboard.writeText(link).then(
    () => toast.success("Link copied"),
    () => toast.error("Couldn't copy the link"),
  );
const archive = () =>
  toast("Chat archived", {
    action: { label: "Undo", onAction: () => void toast.success("Chat restored") },
  });
const finish = () => toast("Billing export finished", { description: "A run in another chat is done." });
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <button type="button" data-kind-button="secondary" @click="copy">Copy link</button>
    <button type="button" data-kind-button="secondary" @click="archive">Archive chat</button>
    <button type="button" data-kind-button="secondary" @click="finish">Finish a background run</button>
  </div>
  <Toaster />
</template>
