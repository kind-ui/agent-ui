// Drives a real ACP agent through the chat view and branches the components render: it approves a file edit,
// edits the first prompt onto a new branch, switches back and continues the original session.
// Usage: node scripts/acp-live.mjs <command> [arguments...], for example `npx -y opencode-ai acp`.
// It runs the agent in a new temporary directory, which it leaves for you to inspect.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";
import { createChatView } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { createChatBranches } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
import { ndJsonStream } from "@kind-ui/agent-ui/experimental/acp";
import { createAcpChat } from "@kind-ui/agent-ui/experimental/acp/chat";

const [command, ...args] = process.argv.slice(2);
if (!command) throw new Error("Usage: node scripts/acp-live.mjs <ACP agent> [arguments...]");

const cwd = mkdtempSync(join(tmpdir(), "acp-live-"));
const written = (name) => existsSync(join(cwd, name)) && readFileSync(join(cwd, name), "utf8").trim();
const agent = spawn(command, args, { cwd, stdio: ["pipe", "pipe", "inherit"] });
const chat = createAcpChat(ndJsonStream(Writable.toWeb(agent.stdin), Readable.toWeb(agent.stdout)), { cwd });
const view = createChatView({ branches: createChatBranches() });
const actions = view.actions(chat);
const approved = new Set();
const off = chat.subscribe(() => {
  for (const part of view.read(chat).messages.at(-1)?.parts ?? []) {
    const approval =
      part.type === "step" && part.step.status === "awaiting-input" && part.step.call?.approval;
    if (!approval || approved.has(approval.approvalId)) continue;
    approved.add(approval.approvalId);
    console.log(`approve: ${part.step.call.title ?? part.step.call.name}`);
    actions.approve(approval);
  }
});
const failed = new Promise((_, reject) => {
  agent.once("error", reject);
  agent.once("exit", (code, signal) => reject(new Error(`ACP agent exited: ${signal ?? code}`)));
});
const run = (work) => {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("ACP turn timed out")), 180_000);
  });
  return Promise.race([failed, timeout, work]).finally(() => clearTimeout(timer));
};
const check = (ok, message) => {
  if (!ok) throw new Error(message);
  console.log(`ok: ${message}`);
};
const answer = () =>
  chat.messages
    .at(-1)
    ?.parts.filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("")
    .trim();

try {
  await run(
    chat.sendMessage({ text: "Create note.txt containing exactly the word hello. Use your file tools." }),
  );
  check(written("note.txt") === "hello", "the agent wrote note.txt");
  const original = chat.messages;
  view.read(chat);
  await run(actions.edit(original[0].id, "Create other.txt containing exactly the word world."));
  check(written("other.txt") === "world", "the edited prompt wrote other.txt");
  check(view.read(chat).messages[0].branch?.count === 2, "the edit is a second branch");
  check(actions.switchBranch(original[0].id, 0), "switched back to the first branch");
  await run(chat.sendMessage({ text: "What did you write to note.txt? Reply with the word only." }));
  check(/hello/i.test(answer() ?? ""), "the first branch kept its session");
} finally {
  off();
  chat.close();
  agent.kill();
  console.log(`workspace: ${cwd}`);
}
