// Written by scripts/build-genui-basic.mjs from the Kind catalog (kind-catalog.v1.json); don't edit.
import type { CatalogSpec } from "./catalog.js";

export const kindCatalog: CatalogSpec = {
  id: "https://kindui.dev/a2ui/v1/catalog.json",
  version: "1.0",
  components: {
    Table: { props: { caption: "string", rows: "value" } },
    Facts: { props: { items: "value" } },
  },
  functions: {},
};
