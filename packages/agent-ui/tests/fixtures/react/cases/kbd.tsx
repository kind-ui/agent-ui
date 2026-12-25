import { Kbd } from "../../../../src/react/kbd.js";

export const cases = {
  all: () => (
    <p className="p-6">
      Press <Kbd id="search" keys="mod+k" /> to search, <Kbd id="help" keys="?" /> for help, or{" "}
      <Kbd id="written">Esc</Kbd> to close.
    </p>
  ),
};
