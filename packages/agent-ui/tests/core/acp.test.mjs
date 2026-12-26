import assert from "node:assert/strict";
import { test } from "node:test";
import { agent, PROTOCOL_VERSION } from "@agentclientprotocol/sdk/unstable";
import { createAcpBackend } from "@kind-ui/agent-ui/experimental/acp";

function connect(app, options) {
  const incoming = new TransformStream();
  const outgoing = new TransformStream();
  const remote = app.connect({ readable: outgoing.readable, writable: incoming.writable });
  const backend = createAcpBackend({ readable: incoming.readable, writable: outgoing.writable }, options);
  return {
    backend,
    close: () => {
      backend.close();
      remote.close();
    },
  };
}

test("ACP routes a prompt, updates and permission decisions through the SDK", async (t) => {
  const updates = [];
  const app = agent()
    .onRequest("initialize", () => ({ protocolVersion: PROTOCOL_VERSION }))
    .onRequest("session/new", () => ({ sessionId: "root" }))
    .onRequest("session/prompt", async ({ client, params }) => {
      const { sessionId } = params;
      assert.deepEqual(params.prompt, [{ type: "text", text: "Review this file" }]);
      const toolCall = { toolCallId: "read", title: "Read a file" };
      const outcome = await client.request("session/request_permission", {
        sessionId,
        toolCall,
        options: [{ optionId: "read-once", name: "Allow once", kind: "allow_once" }],
      });
      assert.deepEqual(outcome, { outcome: { outcome: "selected", optionId: "read-once" } });
      await client.notify("session/update", {
        sessionId,
        update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Done" } },
      });
      return { stopReason: "end_turn" };
    });
  const { backend, close } = connect(app, {
    onUpdate: (event) => updates.push(event),
    onPermission: ({ toolCall, options }) => {
      assert.equal(toolCall.toolCallId, "read");
      return options[0].optionId;
    },
  });
  t.after(close);
  const { sessionId } = await backend.open({ cwd: "/workspace", mcpServers: [] });
  assert.deepEqual(await backend.prompt(sessionId, [{ type: "text", text: "Review this file" }]), {
    stopReason: "end_turn",
  });
  assert.deepEqual(updates, [
    {
      sessionId: "root",
      update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Done" } },
    },
  ]);
});

test("ACP forks only at an advertised cursor and leaves the source session intact", async (t) => {
  const prompts = [];
  const forks = [];
  const app = agent()
    .onRequest("initialize", ({ params }) => {
      assert.deepEqual(params.clientCapabilities?.session?.cursors, {});
      return { protocolVersion: PROTOCOL_VERSION, agentCapabilities: { sessionCapabilities: { fork: {} } } };
    })
    .onRequest("session/new", () => ({ sessionId: "original" }))
    .onRequest("session/prompt", async ({ params, client }) => {
      prompts.push(params.sessionId);
      if (params.sessionId === "original") {
        await client.notify("session/update", {
          sessionId: params.sessionId,
          update: {
            sessionUpdate: "cursor_update",
            cursorId: "before-first",
            anchor: { type: "user_message", messageId: "first", position: "before" },
            capabilities: { fork: {} },
          },
        });
      }
      return { stopReason: "end_turn" };
    })
    .onRequest("session/fork", ({ params }) => {
      forks.push(params);
      return { sessionId: "edited" };
    });
  const { backend, close } = connect(app);
  t.after(close);
  const request = { cwd: "/workspace", mcpServers: [] };
  await backend.open(request);
  await assert.rejects(backend.fork("original", "before-first"), /cursor/i);
  await backend.prompt("original", [{ type: "text", text: "Original" }]);
  assert.equal(backend.forkCursor("original", "first", "before"), "before-first");
  assert.equal((await backend.fork("original", "before-first")).sessionId, "edited");
  await backend.prompt("edited", [{ type: "text", text: "Replacement" }]);
  await backend.prompt("original", [{ type: "text", text: "Continue original" }]);
  assert.deepEqual(forks, [{ ...request, sessionId: "original", cursorId: "before-first" }]);
  assert.deepEqual(prompts, ["original", "edited", "original"]);
});
