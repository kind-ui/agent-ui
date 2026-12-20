<script lang="ts">
export const variants = ["basic", "invalid", "proxy"] as const;
</script>

<script setup lang="ts">
import { ToolFrame } from "../../../../src/vue/tool-frame.js";
import { expose } from "../../shared/expose.js";
import { forecastCall, frameHost, invalidResource, viewResource } from "../../shared/sandbox-frames.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const { host, onToolCall, onMessage } = frameHost();
expose({ kindHost: host });
const basic = props.variant === "basic";
</script>

<template>
  <ToolFrame
    id="frame"
    label="Weather"
    :resource="variant === 'invalid' ? invalidResource : viewResource"
    :call="basic ? forecastCall : undefined"
    :theme="basic ? 'dark' : undefined"
    :proxy="variant === 'proxy' ? (params.get('proxy') ?? '') : undefined"
    :on-tool-call="basic ? onToolCall : undefined"
    :on-message="basic ? onMessage : undefined"
    class="m-4 w-[36rem] max-w-[calc(100vw-2rem)]"
  />
</template>
