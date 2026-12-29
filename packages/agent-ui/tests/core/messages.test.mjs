import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import * as core from "@kind-ui/agent-ui/core";
import {
  CODE_BLOCK_MESSAGES,
  codeBlockPrimitive,
  connectionStatusPrimitive,
  connectionStatusText,
  formatLabel,
  guardrailNoticePrimitive,
  markdownTablePrimitive,
  markdownViewPrimitive,
  mergeMessages,
  noticePrimitive,
  translate,
  translatorFor,
} from "@kind-ui/agent-ui/core";

const attrs = (primitive, instance, slot) => primitive.slots[slot].attrs(instance.get(), instance.part(slot));
const slotState = (primitive, instance, slot) =>
  primitive.slots[slot].state(instance.get(), instance.part(slot));

test("Toaster's dismiss label falls back to English and accepts instance and catalog overrides", () => {
  const dismiss = (options) => translate(core.TOASTER_MESSAGES, options)("dismiss");
  assert.equal(dismiss({}), "Dismiss");
  const messages = { toaster: { dismiss: "Fermer" } };
  assert.equal(dismiss({ messages }), "Fermer");
  assert.equal(dismiss({ messages, labels: { dismiss: "Masquer" } }), "Masquer");
});

test("Conversation reads the earlier-history message from its active catalog", () => {
  const { conversationPrimitive: primitive } = core;
  const conversation = primitive({ hasEarlier: false });
  const label = () => slotState(primitive, conversation, "earlier").label;
  assert.equal(label(), "Beginning of conversation");
  const messages = { conversation: { beginningOfConversation: "Début", loadingEarlier: "Chargement" } };
  conversation.setOptions({ hasEarlier: false, messages });
  assert.equal(label(), "Début");
  assert.equal(core.earlierLabel({ ...conversation.get(), loadingEarlier: true }), "Chargement");
  conversation.destroy();
});

test("Diff translates view controls and file notes when its catalog changes", () => {
  const { diffPrimitive: primitive } = core;
  const files = [{ path: "image.png" }];
  const diff = primitive({ files });
  assert.equal(attrs(primitive, diff, "wrap-toggle")["aria-label"], "Wrap lines");
  const messages = { diff: { wrapLines: "Retour à la ligne", binaryFile: "Fichier binaire" } };
  diff.setOptions({ files, messages });
  assert.equal(attrs(primitive, diff, "wrap-toggle")["aria-label"], "Retour à la ligne");
  assert.equal(diff.get().files["image.png"].note, "Fichier binaire");
  diff.destroy();
});

test("Diff reformats an existing failure when its catalog changes", async () => {
  const options = {
    files: [{ path: "notes.txt", before: "old", after: "new" }],
    onKeep: () => Promise.reject(new Error("Keep failed")),
  };
  const diff = core.diffPrimitive(options);
  diff.api.keep("notes.txt");
  await setImmediate();
  assert.equal(diff.get().files["notes.txt"].error, "Couldn't keep `notes.txt`");
  diff.setOptions({ ...options, messages: { diff: { keepFileError: "Impossible de garder {name}" } } });
  assert.equal(diff.get().files["notes.txt"].error, "Impossible de garder notes.txt");
  diff.destroy();
});

test("a message fills in its placeholders, formatting numbers for the locale", () => {
  assert.equal(formatLabel("Retrying in {seconds} s", { seconds: 5 }), "Retrying in 5 s");
  assert.equal(formatLabel("{count} files", { count: 1234.5 }, "de"), "1.234,5 files");
  assert.equal(formatLabel("{missing} stays", {}), "{missing} stays");
  assert.equal(
    formatLabel((params) => `${params.name}!`, { name: "Hi" }),
    "Hi!",
  );
});

test("plural forms follow the locale's rules, and fall back to other", () => {
  const files = { one: "{count} file", other: "{count} files" };
  assert.equal(formatLabel(files, { count: 1 }), "1 file");
  assert.equal(formatLabel(files, { count: 2 }), "2 files");
  const ru = { one: "{count} файл", few: "{count} файла", many: "{count} файлов", other: "{count} файла" };
  assert.equal(formatLabel(ru, { count: 3 }, "ru"), "3 файла");
  assert.equal(formatLabel(ru, { count: 5 }, "ru"), "5 файлов");
  assert.equal(formatLabel(ru, { count: 21 }, "ru"), "21 файл");
  assert.equal(formatLabel({ other: "{count} items" }, { count: 1 }, "not a locale!"), "1 items");
});

test("English fallback plurals still use English grammar in another locale", () => {
  const diff = core.diffPrimitive({ messages: { locale: "ja" } });
  assert.equal(diff.get().t("filesChanged", { count: 1 }), "1 file changed");
  diff.destroy();
});

test("labels win over the component's messages, which win over shared ones and the defaults", () => {
  const t = (options) => translate(CODE_BLOCK_MESSAGES, options);
  assert.equal(t({})("copyCode"), "Copy code");
  assert.equal(t({ messages: { copy: { copied: "Copié" } } })("copied"), "Copié");
  const messages = {
    copy: { copied: "Copié" },
    codeBlock: { copied: "Code copié", copyCode: "Copier le code" },
  };
  assert.equal(t({ messages })("copied"), "Code copié");
  assert.equal(t({ messages, labels: { copyCode: "Copier" } })("copyCode"), "Copier");
  // Only own keys count, so a key named after `Object`'s methods is no message.
  assert.equal(
    t({ messages: { codeBlock: Object.create({ wrapLines: "inherited" }) } })("wrapLines"),
    "Wrap lines",
  );
  assert.equal(t({})("constructor"), "constructor");
});

test("a translator stays the same while its messages and labels do", () => {
  const messages = { codeBlock: { copyCode: "Copier" } };
  const first = translatorFor(CODE_BLOCK_MESSAGES, { messages, labels: { wrapLines: "Retour" } });
  assert.equal(translatorFor(CODE_BLOCK_MESSAGES, { messages, labels: { wrapLines: "Retour" } }), first);
  assert.notEqual(translatorFor(CODE_BLOCK_MESSAGES, { messages, labels: { wrapLines: "Autre" } }), first);
  assert.notEqual(translatorFor(CODE_BLOCK_MESSAGES, { messages: { ...messages } }), first);
  // An inline plural label holding the same words keeps the translator.
  const plural = translatorFor(CODE_BLOCK_MESSAGES, {
    messages,
    labels: { retry: { one: "a", other: "b" } },
  });
  assert.equal(
    translatorFor(CODE_BLOCK_MESSAGES, { messages, labels: { retry: { one: "a", other: "b" } } }),
    plural,
  );
});

test("inner messages override outer ones per component", () => {
  const merged = mergeMessages(
    { locale: "fr", codeBlock: { copyCode: "Copier", wrapLines: "Retour" }, notice: { dismiss: "Fermer" } },
    { codeBlock: { copyCode: "Copier le code" } },
  );
  assert.deepEqual(merged, {
    locale: "fr",
    codeBlock: { copyCode: "Copier le code", wrapLines: "Retour" },
    notice: { dismiss: "Fermer" },
  });
  const outer = { locale: "fr" };
  assert.equal(mergeMessages(outer, undefined), outer);
  // Providers merge on every read, so the same pair gives the same object and components keep their translator.
  const inner = { notice: { dismiss: "Fermer" } };
  assert.equal(mergeMessages(outer, inner), mergeMessages(outer, inner));
  // A nested provider's unset keys keep the outer ones.
  assert.deepEqual(
    mergeMessages(
      { locale: "fr", codeBlock: { copyCode: "Copier" } },
      { locale: undefined, codeBlock: { copyCode: undefined, wrapLines: "Retour" }, notice: undefined },
    ),
    { locale: "fr", codeBlock: { copyCode: "Copier", wrapLines: "Retour" } },
  );
});

test("Code Block's controls read its messages and labels", () => {
  const block = codeBlockPrimitive({ code: "x", messages: { codeBlock: { copyCode: "Copier le code" } } });
  assert.equal(attrs(codeBlockPrimitive, block, "copy")["aria-label"], "Copier le code");
  assert.equal(attrs(codeBlockPrimitive, block, "wrap")["aria-label"], "Wrap lines");
  block.setOptions({ code: "x", labels: { wrapLines: "Retour à la ligne" } });
  assert.equal(attrs(codeBlockPrimitive, block, "copy")["aria-label"], "Copy code");
  assert.equal(attrs(codeBlockPrimitive, block, "wrap")["aria-label"], "Retour à la ligne");
  assert.deepEqual(slotState(codeBlockPrimitive, block, "retry"), { label: "Retry" });
});

test("Markdown names its code blocks and tables in its words", () => {
  const view = markdownViewPrimitive({ source: "x", messages: { markdown: { code: "Code source" } } });
  const state = slotState(markdownViewPrimitive, view, "root");
  assert.equal(state.codeLabel, "Code source");
  assert.equal(state.tableLabel, "Table");
});

test("Markdown Table's copy button and formats menu read its words", () => {
  const table = markdownTablePrimitive({
    labels: { copyTable: "Copier le tableau", copyAsCsv: "Copier en CSV" },
  });
  assert.equal(attrs(markdownTablePrimitive, table, "copy")["aria-label"], "Copier le tableau");
  const { rows } = slotState(markdownTablePrimitive, table, "formats-content");
  assert.deepEqual(
    rows.map((row) => row.label),
    ["Copy as Markdown", "Copier en CSV", "Copy as HTML"],
  );
  table.setOptions({ messages: { markdownTable: { copyAs: "Copier en" } } });
  assert.equal(table.get().label, "Copier en");
});

test("Connection Status keeps a labels countdown of seconds, and reads a countdown message's params", () => {
  const legacy = connectionStatusPrimitive({
    state: "reconnecting",
    labels: { countdown: (s) => `Encore ${s} s` },
  });
  assert.equal(connectionStatusText({ ...legacy.get(), seconds: 9, spareDigits: 1 }), "Encore 9 s");
  const status = connectionStatusPrimitive({
    state: "reconnecting",
    messages: { connectionStatus: { countdown: "Nouvel essai dans {seconds} s", offline: "Hors ligne" } },
  });
  assert.equal(connectionStatusText({ ...status.get(), seconds: 9 }), "Nouvel essai dans 9 s");
  status.setOptions({ state: "offline", messages: { connectionStatus: { offline: "Hors ligne" } } });
  assert.equal(connectionStatusText(status.get()), "Hors ligne");
  // The default countdown keeps a digit's room for each digit it has lost.
  const plain = connectionStatusPrimitive({ state: "reconnecting" });
  assert.equal(connectionStatusText({ ...plain.get(), seconds: 9, spareDigits: 1 }), "Retrying in 9 s\u2007");
});

test("Notice's mark, Dismiss, copy button and reset line read its words", () => {
  const notice = noticePrimitive({
    variant: "error",
    copyText: "boom",
    onDismiss: () => {},
    dismissible: true,
    resetsAt: "2026-01-01T00:00:00Z",
    messages: { notice: { error: "Erreur", dismiss: "Fermer" } },
    labels: { copyError: "Copier l'erreur", sendAgain: "Réessayez." },
  });
  assert.equal(attrs(noticePrimitive, notice, "icon")["aria-label"], "Erreur");
  assert.equal(attrs(noticePrimitive, notice, "dismiss")["aria-label"], "Fermer");
  assert.deepEqual(slotState(noticePrimitive, notice, "copy"), { label: "Copier l'erreur" });
  assert.equal(notice.api.resetText({ ...notice.get(), resetSeconds: 0 }), "Réessayez.");
  assert.equal(
    notice.api.resetText({ ...notice.get(), resetSeconds: 120 }),
    "You can send messages again in 2 min.",
  );
});

test("Guardrail Notice titles and Why? read its words, over the ones it shares with Notice", () => {
  const notice = guardrailNoticePrimitive({
    blocking: true,
    detail: "Policy",
    onDismiss: () => {},
    messages: { notice: { dismiss: "Fermer" }, guardrailNotice: { blocked: "Réponse bloquée" } },
    labels: { why: "Pourquoi ?" },
  });
  assert.equal(notice.get().label, "Réponse bloquée");
  assert.equal(attrs(guardrailNoticePrimitive, notice, "dismiss")["aria-label"], "Fermer");
  assert.deepEqual(slotState(guardrailNoticePrimitive, notice, "detail-trigger"), { label: "Pourquoi ?" });
  notice.setOptions({ blocking: false, detail: "Policy" });
  assert.equal(notice.get().label, "Response filtered");
});

test("Shortcuts Sheet, File Tree and Share Dialog read their words from their catalogs", () => {
  const sheet = core.shortcutsSheetPrimitive({
    registered: false,
    messages: { shortcutsSheet: { label: "Raccourcis", done: "Terminé", general: "Général" } },
  });
  assert.equal(sheet.get().label, "Raccourcis");
  assert.equal(sheet.get().t("done"), "Terminé");
  sheet.destroy();

  const tree = core.fileTreePrimitive({ files: [], messages: { fileTree: { label: "Fichiers" } } });
  assert.equal(tree.get().t("label"), "Fichiers");
  assert.equal(tree.get().t("additions", { count: 2 }), "2 additions");
  tree.destroy();

  const share = core.shareDialogPrimitive({ labels: { label: "Partager", done: "OK" } });
  assert.equal(share.get().label, "Partager");
  assert.equal(slotState(core.shareDialogPrimitive, share, "close").label, "OK");
  share.destroy();
});

test("Picker, Model Selector and Thread Search share the picker's words under their own catalogs", () => {
  const picker = core.pickerPrimitive({ items: [], messages: { picker: { placeholder: "Rechercher…" } } });
  assert.equal(picker.get().placeholder, "Rechercher…");
  picker.destroy();

  const models = core.modelSelectorPrimitive({
    models: [],
    messages: { modelSelector: { emptyText: "Aucun" } },
  });
  assert.equal(models.get().emptyText, "Aucun");
  assert.equal(models.get().placeholder, "Search models…");
  models.destroy();

  const search = core.threadSearchPrimitive({
    threads: [],
    messages: { threadSearch: { label: "Chercher", navigate: "Naviguer" } },
  });
  assert.equal(search.get().label, "Chercher");
  assert.equal(slotState(core.threadSearchPrimitive, search, "hints").navigate, "Naviguer");
  search.destroy();
});

test("Terminal's question, status lines and buttons read its words, keeping the command as code", () => {
  const approval = { approvalId: "run", generation: 1, state: "requested" };
  const terminal = core.terminalPrimitive({
    command: "npm test",
    defaultOpen: true,
    approval,
    outputStatus: "loading",
    messages: { terminal: { runCommand: "Lancer {command} ?", loadingOutput: "Chargement…", run: "Lancer" } },
  });
  const state = terminal.get();
  assert.deepEqual(terminal.api.titleSpans(state), ["Lancer ", "npm test", " ?"]);
  assert.equal(state.outputMessage, "Chargement…");
  assert.equal(state.approveLabel, "Lancer");
  assert.equal(terminal.api.resizeState(state).label, "Resize output");
  terminal.setOptions({ command: "npm test", exitCode: 2, labels: { exit: "Code {code}" } });
  assert.equal(slotState(core.terminalPrimitive, terminal, "exit").text, "Code 2");
  terminal.destroy();
});
