import type { SettingsValues } from "@kind-ui/agent-ui";
import type { MotionMode } from "@kind-ui/agent-ui/core";
import { useEffect, useState } from "react";
import { SettingsMenu } from "../../../../src/react/settings-menu.js";
import {
  initialValues,
  longSettings,
  longValues,
  settings,
  settingsMenuHost,
} from "../../shared/settings-menu.js";

const { host, change } = settingsMenuHost();

function Page({ motion, refusing, long }: { motion?: MotionMode; refusing?: boolean; long?: boolean }) {
  const [values, setValues] = useState<SettingsValues>(long ? longValues : initialValues);
  useEffect(() => {
    Object.assign(window, { kindHost: host });
  }, []);
  return (
    <div className="p-6">
      <SettingsMenu
        id="settings"
        settings={long ? longSettings : settings}
        values={values}
        onValuesChange={(next, details) => {
          change(next, details);
          if (refusing) details.cancel();
          else setValues(next);
        }}
        motion={motion}
      />
    </div>
  );
}

export const cases = {
  all: () => <Page />,
  reduced: () => <Page motion="reduced" />,
  refusing: () => <Page refusing />,
  long: () => <Page long />,
};
