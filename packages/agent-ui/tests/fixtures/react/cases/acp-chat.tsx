import { useEffect, useState, useSyncExternalStore } from "react";
import { ChatComposer, ChatConversation } from "../../../../src/react/ai-sdk-chat.js";
import { Notice } from "../../../../src/react/notice.js";
import { type AcpFixture, connectFixture, signInMessage } from "../../shared/acp-chat.js";

function Chat({ chat }: Pick<AcpFixture, "chat">) {
  useSyncExternalStore(chat.subscribe, () => chat.messages);
  const status = useSyncExternalStore(chat.subscribe, () => chat.status);
  const [signInError, setSignInError] = useState("");
  return (
    <div className="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
      {chat.authRequired && (
        <Notice
          variant="error"
          label="Sign in to the agent"
          actions={chat.authMethods.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              disabled={status === "submitted"}
              onClick={async () => {
                setSignInError("");
                try {
                  await chat.authenticate(id);
                } catch (error) {
                  setSignInError(signInMessage(error));
                }
              }}
            >
              {name}
            </button>
          ))}
        >
          {signInError || "Choose a sign-in method."}
        </Notice>
      )}
      <ChatConversation chat={chat} branches />
      <ChatComposer chat={chat} disabled={chat.authRequired} />
    </div>
  );
}

function Fixture() {
  const [fixture, setFixture] = useState<AcpFixture>();
  useEffect(() => {
    const connection = connectFixture();
    setFixture(connection);
    return connection.close;
  }, []);
  return fixture && <Chat chat={fixture.chat} />;
}

export const cases = { chat: () => <Fixture /> };
