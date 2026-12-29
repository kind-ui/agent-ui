import { useEffect, useState } from "react";
import { ModelControl } from "../../../../src/react/model-control.js";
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

function Page({ refusing, controlled }: { refusing?: boolean; controlled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);
  useEffect(() => {
    Object.assign(window, { kindHost: host });
  }, []);
  return (
    <div className="p-6">
      {controlled && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setOpenRow("effort");
          }}
        >
          Open effort
        </button>
      )}
      <ModelControl
        {...(controlled && {
          open,
          openRow,
          onOpenChange: (next: boolean) => {
            setOpen(next);
            if (!next) setOpenRow(null);
          },
          onOpenRowChange: setOpenRow,
          shortcut: "mod+k",
          rowShortcuts: { effort: "mod+e" },
          triggerProps: { id: "model-button", "data-host-trigger": "model" },
        })}
        id="control"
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
          if (refusing) details.cancel();
        }}
        onEffortChange={(value, details) => {
          record("effort")(value, details);
          if (refusing) details.cancel();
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
    <div className="p-6">
      <ModelControl id="control" models={costModels} defaultModel="claude-sonnet-5.5" {...managedSettings} />
    </div>
  ),
  all: () => <Page />,
  controlled: () => <Page controlled />,
  refusing: () => <Page refusing />,
};
