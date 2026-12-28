import { useEffect } from "react";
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

function Page({ refusing }: { refusing?: boolean }) {
  useEffect(() => {
    Object.assign(window, { kindHost: host });
  }, []);
  return (
    <div className="p-6">
      <ModelControl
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
  refusing: () => <Page refusing />,
};
