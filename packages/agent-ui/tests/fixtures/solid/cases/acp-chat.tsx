import { createSignal, For, onSettled, Show } from "solid-js";
import { ChatComposer, ChatConversation } from "../../../../src/solid/ai-sdk-chat.js";
import { Notice } from "../../../../src/solid/notice.js";
import { type AcpFixture, connectFixture, signInMessage } from "../../shared/acp-chat.js";

function Chat(props: Pick<AcpFixture, "chat">) {
  // The chat isn't reactive: follow its changes so the sign-in state is read again.
  const [changes, changed] = createSignal(undefined, { equals: false });
  onSettled(() => props.chat.subscribe(() => changed(undefined)));
  const authRequired = () => (changes(), props.chat.authRequired);
  const [signInError, setSignInError] = createSignal("");
  const signIn = async (id: string) => {
    setSignInError("");
    try {
      await props.chat.authenticate(id);
    } catch (error) {
      setSignInError(signInMessage(error));
    }
  };
  return (
    <div class="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
      <Show when={authRequired()}>
        <Notice
          variant="error"
          label="Sign in to the agent"
          actions={
            <For each={props.chat.authMethods}>
              {(method) => (
                <button
                  type="button"
                  disabled={(changes(), props.chat.status === "submitted")}
                  onClick={() => signIn(method.id)}
                >
                  {method.name}
                </button>
              )}
            </For>
          }
        >
          {signInError() || "Choose a sign-in method."}
        </Notice>
      </Show>
      <ChatConversation chat={props.chat} branches />
      <ChatComposer chat={props.chat} disabled={authRequired()} />
    </div>
  );
}

function Fixture() {
  const [fixture, setFixture] = createSignal<AcpFixture>();
  onSettled(() => {
    const connection = connectFixture();
    setFixture(connection);
    return connection.close;
  });
  return <Show when={fixture()}>{(connection) => <Chat chat={connection().chat} />}</Show>;
}

export const cases = { chat: () => <Fixture /> };
