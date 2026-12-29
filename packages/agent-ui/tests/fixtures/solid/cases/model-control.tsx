import { createSignal, onSettled, Show } from "solid-js";
import { ModelControl } from "../../../../src/solid/model-control.js";
import { expose } from "../../shared/expose.js";
import {
  contextWindows,
  controlHost,
  levels,
  managedSettings,
  modelActions,
  moreModels,
  settings,
} from "../../shared/model-control.js";
import { costModels } from "../../shared/model-selector.js";

const { host, record } = controlHost();

function Page(props: { refusing?: boolean; controlled?: boolean }) {
  const [open, setOpen] = createSignal(false);
  const [openRow, setOpenRow] = createSignal<string | null>(null);
  onSettled(() => expose({ kindHost: host }));
  return (
    <div class="p-6">
      <Show when={props.controlled}>
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setOpenRow("effort");
          }}
        >
          Open effort
        </button>
      </Show>
      <ModelControl
        id="control"
        open={props.controlled ? open() : undefined}
        openRow={props.controlled ? openRow() : undefined}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setOpenRow(null);
        }}
        onOpenRowChange={setOpenRow}
        shortcut={props.controlled ? "mod+k" : undefined}
        rowShortcuts={props.controlled ? { effort: "mod+e" } : undefined}
        triggerProps={props.controlled ? { id: "model-button", "data-host-trigger": "model" } : undefined}
        models={moreModels}
        levels={levels}
        contextWindows={contextWindows}
        settings={settings}
        defaultModel="opus"
        defaultEffort="medium"
        defaultContextWindow="1m"
        defaultValues={{ fast: false }}
        onModelChange={(value, details) => {
          record("model")(value, details);
          if (props.refusing) details.cancel();
        }}
        onEffortChange={(value, details) => {
          record("effort")(value, details);
          if (props.refusing) details.cancel();
        }}
        onContextWindowChange={record("context-window")}
        onValuesChange={(values, details) => record(details.id)(values[details.id], details)}
        actions={modelActions}
        onAction={record("action")}
      />
    </div>
  );
}

export const cases = {
  cost: () => (
    <div class="p-6">
      <ModelControl id="control" models={costModels} defaultModel="claude-sonnet-5.5" {...managedSettings} />
    </div>
  ),
  all: () => <Page />,
  controlled: () => <Page controlled />,
  refusing: () => <Page refusing />,
};
