import { agent, PROTOCOL_VERSION, RequestError } from "@agentclientprotocol/sdk/unstable";
import { createAcpChat } from "@kind-ui/agent-ui/experimental/acp/chat";

/**
 * An ACP chat connected to an in-page agent: signing in fails once, then works; the first session is "original" and
 * a fork "revision"; each answer echoes the prompt after its session's name.
 */
export function connectFixture() {
  const toClient = new TransformStream();
  const toAgent = new TransformStream();
  let signedIn = false;
  let signInAttempts = 0;
  let prompts = 0;
  const remote = agent()
    .onRequest("initialize", () => ({
      protocolVersion: PROTOCOL_VERSION,
      authMethods: [{ id: "fixture", name: "Sign in" }],
      agentCapabilities: { sessionCapabilities: { fork: {} } },
    }))
    .onRequest("authenticate", () => {
      if (++signInAttempts === 1) throw new RequestError(-32000, "Sign-in failed. Try again.");
      signedIn = true;
      return {};
    })
    .onRequest("session/new", () => ({ sessionId: "original" }))
    .onRequest("session/fork", () => ({ sessionId: "revision" }))
    .onRequest("session/prompt", async ({ client, params: { sessionId, prompt } }) => {
      if (!signedIn) throw new RequestError(-32000, "Authentication required");
      const content = prompt[0];
      if (content?.type !== "text") throw RequestError.invalidParams();
      const messageId = `prompt-${++prompts}`;
      await client.notify("session/update", {
        sessionId,
        update: { sessionUpdate: "user_message_chunk", messageId, content },
      });
      await client.notify("session/update", {
        sessionId,
        update: {
          sessionUpdate: "cursor_update",
          cursorId: messageId,
          anchor: { type: "user_message", messageId, position: "before" },
          capabilities: { fork: {} },
        },
      });
      await client.notify("session/update", {
        sessionId,
        update: {
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: `${sessionId}: ${content.text}` },
        },
      });
      return { stopReason: "end_turn" };
    })
    .connect({ readable: toAgent.readable, writable: toClient.writable });
  const chat = createAcpChat(
    { readable: toClient.readable, writable: toAgent.writable },
    { cwd: "/fixture" },
  );
  return {
    chat,
    close() {
      chat.close();
      remote.close();
    },
  };
}

export type AcpFixture = ReturnType<typeof connectFixture>;

export const signInMessage = (error: unknown) => (error instanceof Error ? error.message : "Sign-in failed.");
