---
name: "a2ui-kind-catalog"
description: "Author A2UI v1.0 JSON for Agent UI's Kind catalog: a Table a person can sort and copy, for tabular results and comparisons, and Facts, labels beside their values, for a summary of key facts."
metadata:
  "catalog_id": "https://kindui.dev/a2ui/v1/catalog.json"
  "protocol_version": "1.0"
  "generated_by": "tools/catalog_skills/generate_catalog_skills.py"
---

# Kind Catalog — Dev-Time Authoring and Migration Skill

Use this skill at development time to author new A2UI JSON payloads conforming to **Kind Catalog** or to adapt existing A2UI payloads (from older protocol versions, earlier versions of this catalog, or other catalogs) so they conform to this catalog.

- **Catalog ID:** `https://kindui.dev/a2ui/v1/catalog.json`
- **Protocol version:** `1.0` (wire `version` field: `"1.0"`)
- **Catalog contents:** 2 component(s), 0 function(s), 0 shared definition(s)
- **Description:** Agent UI's blocks for A2UI v1.0 that the basic catalog has no counterpart for. Immutable once published: a change ships under a new catalog ID.
- **Output format:** Standard A2UI JSON only (a JSON array of A2UI agent-to-renderer message objects, or a single message object when requested). Do not emit A2UI Express, Elemental, Atom, or other DSL formats. Do not wrap JSON in `<a2ui-json>` runtime tags unless the user explicitly asks for runtime streaming tags.
- **Freestanding:** All required JSON Schemas (agent-to-renderer envelope, pruned common types, and full catalog schema) are inlined at the end of this document.

## Authoring new A2UI JSON

Follow these rules whenever you author payloads from scratch:

1. **Message envelope:** Every message object has `"version": "1.0"` and exactly one message key (`createSurface`, `updateComponents`, `updateDataModel`, `deleteSurface`, `callRendererFunction`, or `agentFunctionResponse`).
2. **Surface creation:** Set `createSurface.surfaceId` to a unique string among active surfaces and set `createSurface.catalogId` to the exact catalog ID `https://kindui.dev/a2ui/v1/catalog.json`. Never invent a placeholder URL. In v1.0, `createSurface` may include initial `components` and `dataModel` inline (the renderer applies `dataModel` first, then `components`), or you can send separate `updateDataModel` and `updateComponents` messages after `createSurface`. Do not include `theme` on `createSurface`.
3. **Component tree and ordering:** Every newly created surface must define a component with `"id": "root"` (never use `"component": "Surface"`, which is reserved). Put `"root"` first in `components`, and list every parent component before the child components it references. When a component wraps or anchors another via a `ComponentId` property (such as `child` or `trigger`), place the wrapper in the enclosing container's `children` list and declare the wrapper before the component it references.
4. **Component IDs and integrity:** Component IDs (and every `ComponentId` reference in fields such as `children`, `child`, `trigger`, `actions`, and template `componentId`) must be valid UAX #31 identifiers: letters, digits, and underscores, not starting with a digit (`header_row` and `submitBtn` are valid; `header-row`, `1st_item`, and `card.1` are rejected). Every component in a surface creation payload must be reachable from `root`, with no dangling references and no cycles.
5. **Flat component properties only:** Put `id`, `component`, declared properties from this catalog, and optional protocol envelope keys (`@catalogId`, `@accessibility`, `@metadata`, plus `@checks` only on `Checkable` components) directly on the component object. Never include undeclared properties; the catalog JSON Schema leaves `additionalProperties` open on component objects for forward compatibility, so unvalidated extra properties will silently pass basic schema checks while being ignored or rejected by strict renderers.
6. **Dynamic values, bindings, and functions:** Dynamic properties accept either a literal value, a data binding `{"@path": "/pointer"}`, or a function call `{"@call": "fnName", "args": {...}}`. Plain objects inside `DynamicValue` cannot use unescaped single-`@` keys; escape a literal leading `@` by doubling it (`"@@key"` -> `"@key"`). `${...}` interpolation works only inside `formatString.args.value` (when `formatString` is declared in the catalog), not inside plain string properties or other functions' string arguments (wrap an argument in `formatString` if it needs interpolation). Inside `${...}`, call functions by bare name with named arguments (for example `${formatNumber(value:${/count})}`), never `${@call(...)}`; nested `${...}` wrappers are valid inside `formatString` for explicit bindings and chained function calls (for example `${upper(${now()})}`), and do not invent `+` operators. Prefer structured JSON `{"@call": "..."}` objects for function calls and nested compositions whenever a property or argument accepts a dynamic value.
7. **Child lists, templates, and literal arrays:** Only properties typed `ChildList` accept a static array of component IDs (`["item_a", "item_b"]`) or a dynamic template (`{"componentId": "row_tpl", "path": "/items"}` — note bare `path`, not `@path`). Properties typed as a plain array (`[{...}]` without `ChildList` or `| DataBinding` in the Components table) require a literal JSON array; never pass a `ChildList` template or a `{"@path": ...}` binding to them. To render repeated UI from a `dataModel` array, attach a `ChildList` template to a container whose property is typed `ChildList`. Inside a template, relative paths (`{"@path": "title"}`) resolve against each item, and `{"@call": "@index"}` (with optional `args.offset`) is valid only inside a template.
8. **Data updates:** In `updateDataModel`, `path` is a bare JSON Pointer string (omit or set `"/"` for the root data model), and `value` is required (set `"value": null` to delete the key at `path`).
9. **Actions and user activation:** `Action` properties take either `{"event": {"name": "...", "context": {...}}}` (with optional `userMessage` in v1.0) or `{"functionCall": {"@call": "...", "args": {...}}}`. Functions with `requiresUserActivation: true` may only be invoked from an `Action` `functionCall`, never from reactive component properties or `callRendererFunction`.

## Adapting or migrating existing A2UI content

When given A2UI JSON authored against an older protocol version (v0.8, v0.9, v0.9.1), an older version of this catalog, or a different catalog (such as the Basic catalog or a custom catalog), apply both passes below.

### Pass 1: Upgrade protocol wire format to v1.0

| Source construct | Required target form (`1.0`) |
| --- | --- |
| Missing `version` (v0.8) or `"v0.9"` / `"v0.9.1"` | `"version": "1.0"` on every message |
| v0.8 `beginRendering` / `surfaceUpdate` / `dataModelUpdate` | `createSurface` / `updateComponents` / `updateDataModel` (plain JSON object in `value` instead of typed `valueString`/`valueMap` entries) |
| v0.8 nested wrapper `{"id": "x", "component": {"Text": {...}}}` | Flat object `{"id": "x", "component": "Text", ...}` |
| v0.8 literal wrappers `{"literalString": "Hi"}`, `{"literalNumber": 5}`, `{"literalBoolean": true}` | Direct JSON literals `"Hi"`, `5`, `true` |
| v0.8 / v0.9 `{"path": "/a/b"}` in a dynamic value | `{"@path": "/a/b"}` |
| v0.9 `{"call": "fn", "args": {...}}` | `{"@call": "fn", "args": {...}}` (keep `catalogId` unprefixed if present) |
| v0.9 `accessibility` and `checks` at component root | `@accessibility` and `@checks` (`id` and `component` stay unprefixed) |
| `createSurface.theme` (v0.9) | Remove `theme`; express visual intent with this catalog's own color/shape/typography properties where available |
| `updateDataModel` omitting `value` (v0.9 key deletion) | Set `"value": null` explicitly |
| Non-UAX #31 IDs (`user-card`, `1st_row`) | Rename to UAX #31 (`user_card`, `row_1`) and update every referencing field (`children`, `child`, `trigger`, `actions`, `componentId`) |

**Do not blindly find-and-replace `"path"` or `"call"` across the whole payload.** Keep bare keys in these positions:

1. `ChildList` template objects: `{"componentId": "item_tpl", "path": "/items"}`.
2. `updateDataModel.path` message parameter.
3. Function argument keys literally named `path` (such as `setValue`, `toggleValue`, or `adjustValue` `args.path`).
4. `createSurface.catalogId`, `FunctionCall.catalogId`, `createSurface.metadata`, and plain data values inside `dataModel` or `updateDataModel.value`.

### Pass 2: Adapt components, properties, tokens, and functions to this catalog

1. **Set `catalogId`:** Replace `createSurface.catalogId` with `https://kindui.dev/a2ui/v1/catalog.json` and remove obsolete component-level `@catalogId` overrides unless intentionally mixing catalogs.
2. **Map component types:** Check every `component` name against the **Components** table below. Replace components that were renamed, split, or restructured in this catalog (for example, check whether buttons use a text property versus a child `Text` component, whether cards take `children` versus `child`, whether lists take inline `items` versus `children`, how dialogs/modals declare `open`/`trigger`/`children`/`actions`, and how selection or date/time pickers are split across components).
3. **Rewrite properties and strip leftovers:** For each component, rename properties to the exact names in this catalog and **delete every property from the source catalog that does not exist in this catalog's schema** (such as removed `variant`, `fit`, `axis`, `child`, `name`, or `steps` fields). Move image alt text or accessibility hints into `@accessibility` if the target component has no dedicated description field.
4. **Convert tokens and enum values:** Map colors, typography roles, shapes, spacing, and icon names to the exact values in **Shared definitions and tokens** (or the valid custom format pattern, if the catalog defines one). Never leave bare unprefixed names when the schema requires prefixed tokens.
5. **Map function calls and checks:** Verify every `@call` name and its `args` keys against the **Functions** table below. Ensure `@checks` appears only on components marked `Checkable`, and ensure `requiresUserActivation: true` functions appear only inside `Action.functionCall`.
6. **Verify topology and schema:** Re-check that `root` exists, parents precede children, all component IDs resolve, no orphan components remain after refactoring (for example after collapsing child label components into an inline property), and validate using the instructions in **Dev-time validation**.

## Catalog reference: Kind Catalog

### Catalog guidelines

Use Table for rows of data a person scans, sorts or copies: query results, a list of runs, prices. To compare a few items, make each item a column and each thing they're compared on a row. Keep an answer that's read once as text. Use Facts for a few named values a person scans, like a product's specs or a record's fields: each a label and its value, with an optional hint.

### Components

Each component object uses `id`, `component`, the properties declared below, and optional protocol envelope keys (`@catalogId`, `@accessibility`, `@metadata`, plus `@checks` where marked `Checkable`). Required fields are listed in the second column; `*` inside inline item objects marks required item fields. Type notation: `ChildList` accepts either an array of component IDs or a `{"componentId", "path"}` template; `[...]` without `| DataBinding` requires a literal JSON array (never a template or `{"@path": ...}`); `[...] | DataBinding` accepts either a literal array or `{"@path": ...}`.

| Component | Required | Optional properties and types |
| --- | --- | --- |
| `Table` | `columns` ([{key*, label*, type, format}]), `rows` ([object] \| DataBinding) | `caption` (DynamicString) |
| `Facts` | `items` ([{label*, value*, hint}] \| DataBinding) | `columns` (1\|2) |

### Validated JSON examples

#### Example 1: Laptop specs

```json
[
  {
    "version": "1.0",
    "createSurface": {
      "surfaceId": "specs",
      "catalogId": "https://kindui.dev/a2ui/v1/catalog.json",
      "components": [
        {
          "id": "root",
          "component": "Facts",
          "columns": 2,
          "items": [
            {
              "label": "Weight",
              "value": "1.24 kg",
              "hint": "With the battery in"
            },
            {
              "label": "Battery life",
              "value": "Up to 18 hours"
            },
            {
              "label": "Display",
              "value": "13.6 in, 2560 \u00d7 1664"
            },
            {
              "label": "Memory",
              "value": "16 GB"
            },
            {
              "label": "Ports",
              "value": "2 \u00d7 Thunderbolt 4, MagSafe 3"
            },
            {
              "label": "Price",
              "value": "$1,099",
              "hint": "Before tax"
            }
          ]
        }
      ]
    }
  }
]
```

#### Example 2: Plan comparison

```json
[
  {
    "version": "1.0",
    "createSurface": {
      "surfaceId": "plans",
      "catalogId": "https://kindui.dev/a2ui/v1/catalog.json",
      "components": [
        {
          "id": "root",
          "component": "Table",
          "caption": "Plans",
          "columns": [
            {
              "key": "feature",
              "label": "Feature"
            },
            {
              "key": "starter",
              "label": "Starter"
            },
            {
              "key": "team",
              "label": "Team"
            },
            {
              "key": "enterprise",
              "label": "Enterprise"
            }
          ],
          "rows": [
            {
              "feature": "Seats",
              "starter": "1",
              "team": "Up to 20",
              "enterprise": "Unlimited"
            },
            {
              "feature": "Price per seat",
              "starter": "Free",
              "team": "$24 a month",
              "enterprise": "Custom"
            },
            {
              "feature": "Single sign-on",
              "starter": "No",
              "team": "No",
              "enterprise": "Yes"
            }
          ]
        }
      ]
    }
  }
]
```

#### Example 3: Test runs

```json
[
  {
    "version": "1.0",
    "createSurface": {
      "surfaceId": "test_runs",
      "catalogId": "https://kindui.dev/a2ui/v1/catalog.json",
      "components": [
        {
          "id": "root",
          "component": "Table",
          "caption": "Test runs",
          "columns": [
            {
              "key": "suite",
              "label": "Suite"
            },
            {
              "key": "tests",
              "label": "Tests",
              "type": "number"
            },
            {
              "key": "seconds",
              "label": "Seconds",
              "type": "number",
              "format": {
                "maximumFractionDigits": 1
              }
            },
            {
              "key": "finished",
              "label": "Finished",
              "type": "date"
            },
            {
              "key": "log",
              "label": "Log",
              "type": "link"
            }
          ],
          "rows": {
            "@path": "/runs"
          }
        }
      ],
      "dataModel": {
        "runs": [
          {
            "suite": "unit",
            "tests": 412,
            "seconds": 18.4,
            "finished": "2026-12-21T09:41:00Z",
            "log": {
              "text": "unit log",
              "href": "https://ci.example.com/runs/412"
            }
          },
          {
            "suite": "browser",
            "tests": 96,
            "seconds": 142.9,
            "finished": "2026-12-21T09:44:00Z",
            "log": {
              "text": "browser log",
              "href": "https://ci.example.com/runs/413"
            }
          }
        ]
      }
    }
  }
]
```

## Dev-time validation

Always validate authored or migrated JSON before finishing. Prefer an A2UI SDK when one is available for the project's language; otherwise validate directly against the three inlined JSON Schemas with a Draft 2020-12 JSON Schema library.

### Option A: Validate with an A2UI SDK (recommended when available)

The official A2UI agent SDKs validate message envelopes, catalog component schemas, catalog function schemas, UAX #31 component IDs, reachability from `root`, reference resolution, and `@index` template scoping in one call:

- **Python (`pip install a2ui-agent-sdk`):** `FileSystemCatalogProvider` (or `InMemoryCatalogProvider`) and `validate_payload` from `a2ui.agent`.
- **TypeScript (`npm install @a2ui/agent`):** `FileSystemCatalogProvider` (or `InMemoryCatalogProvider`) and `validatePayload` from `@a2ui/agent`.
- **Dart (`dart pub add a2ui_agent`):** `FileSystemCatalogProvider` (or `InMemoryCatalogProvider`) and `validatePayload` from `package:a2ui_agent/a2ui_agent.dart`.

Python example (including an extra strict check for undeclared component properties):

```python
import json
from pathlib import Path
from a2ui.agent import InMemoryCatalogProvider, validate_payload

catalog_doc = json.loads(Path('catalog.json').read_text(encoding='utf-8'))
payload = json.loads(Path('payload.json').read_text(encoding='utf-8'))
catalog = InMemoryCatalogProvider(catalog_doc).load()
validate_payload([catalog], payload)

# Optional strict check: reject properties not declared on each component.
envelope = {'@accessibility', '@catalogId', '@metadata', 'component', 'id'}

def declared_keys(schema):
    keys = set(envelope)
    seen = set()
    stack = [schema]
    while stack:
        node = stack.pop()
        if not isinstance(node, dict):
            continue
        keys.update(node.get('properties', ()))
        ref = node.get('$ref', '')
        if isinstance(ref, str):
            if ref.endswith('/Checkable'):
                keys.add('@checks')
            elif ref.startswith('#/$defs/') and ref not in seen:
                seen.add(ref)
                stack.append(catalog_doc.get('$defs', {}).get(ref[8:]))
        stack.extend(node.get('allOf') or ())
    return keys

for msg in payload:
    for key in ('createSurface', 'updateComponents'):
        for comp in (msg.get(key) or {}).get('components') or []:
            spec = catalog_doc['components'][comp['component']]
            allowed = declared_keys(spec)
            extra = set(comp) - allowed
            assert not extra, f"{comp['id']} ({comp['component']}): extra keys {sorted(extra)}"
```

### Option B: Validate with a JSON Schema Draft 2020-12 library (any language)

If an A2UI SDK is not available in your language, extract the three JSON objects from the **Authoritative JSON Schemas** section below (`agent_to_renderer.json`, `common_types.json`, and `catalog.json`) and validate in two layers using any Draft 2020-12 validator (for example `ajv` with `--spec=draft2020` and `ajv-formats` in Node.js, or `jsonschema.Draft202012Validator` + `referencing.Registry` in Python):

1. **Message envelope check:** Register `common_types.json` by its `$id`, then validate each message object in the payload array against `agent_to_renderer.json`.
2. **Catalog component and function checks:** Because `agent_to_renderer.json` is catalog-agnostic, also validate:
   - Every component object in `createSurface.components` and `updateComponents.components` against `catalog.json#/$defs/anyComponent` (with `common_types.json` registered; note that `catalog.json` uses relative `common_types.json#/$defs/...` references, so either register `common_types.json` at the URI resolved relative to `catalog.json`'s `$id` or alias `catalog.json`'s `$id` into the same base URL as `common_types.json`). Allow only `id`, `@catalogId`, `@accessibility`, `@metadata` (plus `@checks` on `Checkable` components) in addition to that component's declared `properties` (including those inside `allOf` branches and local `#/$defs/...` mixins), and reject undeclared keys.
   - Every function call object (`{"@call": ...}`) whose `@call` is not `"@index"` against `catalog.json#/$defs/anyFunction`.
3. **Structural checks beyond JSON Schema:** Verify that:
   - Every created surface defines a component with `"id": "root"` and lists parents before children (with `"root"` first).
   - Every component `id` is a valid UAX #31 identifier (`^[\p{XID_Start}_][\p{XID_Continue}]*$`).
   - Every `ComponentId` / `ChildList` reference points to an existing component, every component is reachable from `root`, and there are no cycles.
   - `{"@call": "@index"}` appears only inside components rendered via a `ChildList` template.
   - Functions with `requiresUserActivation: true` appear only inside `Action.functionCall`.

## Authoritative JSON schemas

The exact protocol envelope schema, pruned common types schema, and catalog schema below are generated directly from the A2UI Agent SDK (`DirectJsonFormat` / `SkillGenerator`) and are the final authority for every property, enum, and constraint.

<!-- prettier-ignore-start -->
---BEGIN A2UI JSON SCHEMA---

### Agent to Renderer Schema:
{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://a2ui.org/specification/v1_0/agent_to_renderer.json","title":"A2UI Message Schema","description":"Describes a JSON payload for an A2UI message, which is used to dynamically construct and update user interfaces.","type":"object","oneOf":[{"$ref":"#/$defs/CreateSurfaceMessage"},{"$ref":"#/$defs/UpdateComponentsMessage"},{"$ref":"#/$defs/UpdateDataModelMessage"},{"$ref":"#/$defs/DeleteSurfaceMessage"},{"$ref":"#/$defs/CallRendererFunctionMessage"},{"$ref":"#/$defs/AgentFunctionResponseMessage"}],"$defs":{"CreateSurfaceMessage":{"type":"object","properties":{"version":{"const":"1.0"},"createSurface":{"type":"object","description":"Signals the renderer to create a new surface and begin rendering it. Creating a surface implicitly instantiates the canonical 'Surface' container component ('common_types.json#/$defs/Surface') with 'child': 'root'. It is an error to create a surface with a surfaceId that is currently active without first deleting it; a surfaceId may be reused after deleteSurface. The component tree and initial data model may be provided inline via 'components' and 'dataModel', or sent later in 'updateComponents' and/or 'updateDataModel' messages for the same surfaceId.","properties":{"surfaceId":{"type":"string","description":"The unique identifier for the UI surface to be rendered. It must be unique among active surfaces on the renderer."},"catalogId":{"type":"string","description":"A string that uniquely identifies the default catalog for this surface. It is recommended to prefix this with an internet domain that you own, to avoid conflicts e.g. 'mycompany.com:somecatalog'. Components that do not explicitly specify @catalogId and function calls that do not explicitly specify catalogId will use this surface-level default catalogId."},"sendDataModel":{"type":"boolean","description":"If true, the renderer will send the full data model of this surface in the metadata of every A2A message sent to the agent that created the surface. Defaults to false."},"components":{"$ref":"#/$defs/ComponentsList"},"dataModel":{"type":"object","description":"The initial root data model object for the surface.","additionalProperties":true},"metadata":{"type":"object","description":"Optional surface-level metadata.","properties":{"extensions":{"$ref":"common_types.json#/$defs/Extensions"}},"additionalProperties":false}},"required":["surfaceId"],"additionalProperties":false}},"required":["createSurface","version"],"additionalProperties":false},"Component":{"description":"A UI component for the surface, combining baseline envelope properties with a component definition validated against its resolved catalog (via @catalogId or the surface default catalogId).","allOf":[{"$ref":"common_types.json#/$defs/ComponentCommon"},{"type":"object","properties":{"component":{"type":"string","not":{"const":"Surface"}}},"required":["component"]}]},"ComponentsList":{"type":"array","description":"A list containing UI components for the surface.","minItems":1,"items":{"$ref":"#/$defs/Component"}},"UpdateComponentsMessage":{"type":"object","properties":{"version":{"const":"1.0"},"updateComponents":{"type":"object","description":"Updates a surface with a new set of components. This message can be sent multiple times to update the component tree of an existing surface. One of the components in one of the components lists MUST have an 'id' of 'root' to serve as the root of the component tree. The createSurface message MUST have been previously sent for this surfaceId.","properties":{"surfaceId":{"type":"string","description":"The unique identifier for the UI surface to be updated."},"components":{"$ref":"#/$defs/ComponentsList"}},"required":["surfaceId","components"],"additionalProperties":false}},"required":["updateComponents","version"],"additionalProperties":false},"UpdateDataModelMessage":{"type":"object","properties":{"version":{"const":"1.0"},"updateDataModel":{"type":"object","description":"Updates the data model for an existing surface. This message can be sent multiple times to update the data model. The createSurface message MUST have been previously sent for this surfaceId.","properties":{"surfaceId":{"type":"string","description":"The unique identifier for the UI surface this data model update applies to."},"path":{"type":"string","description":"An optional path to a location within the data model (e.g., '/user/name'). If omitted, or set to '/', refers to the entire data model."},"value":{"description":"The data to be updated in the data model. To delete the key/value at 'path', set 'value' explicitly to null."}},"required":["surfaceId","value"],"additionalProperties":false}},"required":["updateDataModel","version"],"additionalProperties":false},"DeleteSurfaceMessage":{"type":"object","properties":{"version":{"const":"1.0"},"deleteSurface":{"type":"object","description":"Signals the renderer to delete the surface identified by 'surfaceId'. Deleting an unknown or already-deleted surfaceId is a no-op.","properties":{"surfaceId":{"type":"string","description":"The unique identifier for the UI surface to be deleted."}},"required":["surfaceId"],"additionalProperties":false}},"required":["deleteSurface","version"],"additionalProperties":false},"CallRendererFunctionMessage":{"type":"object","properties":{"version":{"const":"1.0"},"callRendererFunction":{"type":"object","description":"Signals the renderer to execute a function locally on behalf of the agent.","properties":{"surfaceId":{"type":"string","description":"Optional ID of the surface whose data model provides the evaluation context for this call. If omitted, the function executes in a surface-independent root context with an empty data model."},"functionCallId":{"$ref":"common_types.json#/$defs/CallId","description":"Unique ID for this instance of the function call. The renderer MUST copy this ID into the return response."},"callFunction":{"allOf":[{"$ref":"common_types.json#/$defs/FunctionCall"},{"required":["catalogId"]}]}},"required":["functionCallId","callFunction"],"additionalProperties":false}},"required":["callRendererFunction","version"],"additionalProperties":false},"AgentFunctionResponseMessage":{"type":"object","properties":{"version":{"const":"1.0"},"agentFunctionResponse":{"$ref":"common_types.json#/$defs/FunctionResponse"}},"required":["agentFunctionResponse","version"],"additionalProperties":false}}}

### Common Types Schema:
{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://a2ui.org/specification/v1_0/common_types.json","title":"A2UI Common Types","description":"Common type definitions used across A2UI schemas.","$defs":{"ComponentId":{"type":"string","description":"The unique identifier for a component, used for both definitions and references within the same surface.","pattern":"^[\\p{XID_Start}_][\\p{XID_Continue}]*$"},"CallId":{"type":"string","description":"The unique identifier for a function call."},"AccessibilityAttributes":{"type":"object","description":"Attributes to enhance accessibility when using assistive technologies like screen readers or model understanding.","properties":{"label":{"$ref":"#/$defs/DynamicString","description":"A short string, typically 1 to 3 words, used by assistive technologies to convey the purpose or intent of an element. For example, an input field might have an accessible label of 'User ID' or a button might be labeled 'Submit'."},"description":{"$ref":"#/$defs/DynamicString","description":"Additional information provided by assistive technologies about an element such as instructions, format requirements, or result of an action. For example, a mute button might have a label of 'Mute' and a description of 'Silences notifications about this conversation'."},"live":{"type":"string","description":"Controls screen reader announcements for dynamic updates (WAI-ARIA aria-live). 'polite' waits for user pause; 'assertive' interrupts immediately for alerts.","enum":["off","polite","assertive"],"default":"off"},"hidden":{"$ref":"#/$defs/DynamicBoolean","description":"Hides the element and its children from assistive technologies when true. Default is false."}},"additionalProperties":false},"Extensions":{"type":"object","description":"Optional extension metadata. Keys MUST be Unicode identifiers (UAX #31). Keys starting with 'a2ui_' are reserved for official extensions.","patternProperties":{"^[\\p{XID_Start}_][\\p{XID_Continue}]*$":{}},"additionalProperties":false},"ComponentCommon":{"type":"object","properties":{"id":{"$ref":"#/$defs/ComponentId"},"@catalogId":{"type":"string","description":"The catalog ID for this component, overriding any surface-level default catalogId."},"@accessibility":{"$ref":"#/$defs/AccessibilityAttributes"},"@metadata":{"type":"object","description":"Optional component-level metadata for vendor extensions.","properties":{"extensions":{"$ref":"#/$defs/Extensions"}},"additionalProperties":false}},"required":["id"]},"DataBinding":{"type":"object","properties":{"@path":{"type":"string","description":"A JSON Pointer path to a value in the data model."}},"required":["@path"],"additionalProperties":false},"DynamicString":{"description":"Represents a string","oneOf":[{"type":"string"},{"$ref":"#/$defs/DataBinding"},{"$ref":"#/$defs/FunctionCall"}]},"DynamicNumber":{"description":"Represents a value that can be either a literal number, a path to a number in the data model, or a function call returning a number.","oneOf":[{"type":"number"},{"$ref":"#/$defs/DataBinding"},{"$ref":"#/$defs/FunctionCall"}]},"DynamicBoolean":{"description":"A boolean value that can be a literal, a path, or a function call returning a boolean or a validation result object (coerced to its 'valid' boolean).","oneOf":[{"type":"boolean"},{"$ref":"#/$defs/DataBinding"},{"$ref":"#/$defs/FunctionCall"}]},"FunctionCommon":{"type":"object","description":"Baseline envelope properties common to all function calls. Function-specific argument schemas ('args') are defined individually by each function in the active catalog.","properties":{"@call":{"type":"string","description":"The name of the function to call."},"catalogId":{"type":"string","description":"The catalog ID for this function, overriding any surface-level default catalogId."}},"required":["@call"]},"IndexSystemFunction":{"type":"object","description":"Returns the 0-based index of the current item when rendering a dynamic list from a template. This function MUST ONLY be available when evaluating template items within a list context.","properties":{"@call":{"const":"@index"},"args":{"type":"object","properties":{"offset":{"$ref":"#/$defs/DynamicNumber","description":"Optional. An offset to add to the 0-based index (e.g., 1 for 1-based indexing). Defaults to 0.","default":0}},"unevaluatedProperties":false}},"required":["@call"],"unevaluatedProperties":false,"returnType":"number"},"FunctionCall":{"type":"object","description":"Invokes a named function, either a reserved system function (such as @index) or a catalog/agent function validated against its resolved catalog.","allOf":[{"$ref":"#/$defs/FunctionCommon"},{"oneOf":[{"$ref":"#/$defs/IndexSystemFunction"},{"type":"object","properties":{"@call":{"type":"string","pattern":"^[^@]"},"catalogId":{"type":"string"},"args":{"type":"object","description":"Arguments passed to the function, validated against the resolved catalog's function schema when declared.","additionalProperties":true}},"required":["@call"],"additionalProperties":false}]}]},"FunctionResponse":{"type":"object","description":"The return response matching a callAgentFunction or callRendererFunction invocation.","properties":{"functionCallId":{"$ref":"#/$defs/CallId","description":"The unique ID matching the initiating function call."},"value":{"description":"The return value of the function. For functions with returnType 'void', set value to null."},"error":{"type":"object","description":"An error object indicating failure of the function execution.","properties":{"code":{"type":"string"},"message":{"type":"string"}},"required":["code","message"],"additionalProperties":false}},"required":["functionCallId"],"oneOf":[{"required":["value"]},{"required":["error"]}],"additionalProperties":false}}}

### Catalog Schema:
{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://kindui.dev/a2ui/v1/catalog.json","protocolVersion":"1.0","title":"Kind Catalog","description":"Agent UI's blocks for A2UI v1.0 that the basic catalog has no counterpart for. Immutable once published: a change ships under a new catalog ID.","catalogId":"https://kindui.dev/a2ui/v1/catalog.json","instructions":"Use Table for rows of data a person scans, sorts or copies: query results, a list of runs, prices. To compare a few items, make each item a column and each thing they're compared on a row. Keep an answer that's read once as text. Use Facts for a few named values a person scans, like a product's specs or a record's fields: each a label and its value, with an optional hint.","components":{"Table":{"type":"object","description":"Rows of values under typed columns. A person can sort by any column and copy the table. The first column's cells head their rows.","properties":{"component":{"const":"Table"},"caption":{"$ref":"common_types.json#/$defs/DynamicString","description":"Names the table, shown above it."},"columns":{"type":"array","description":"The columns, in order.","items":{"type":"object","properties":{"key":{"type":"string","description":"The key each row holds this column's value under."},"label":{"type":"string","description":"The column's heading."},"type":{"type":"string","description":"How the values read and sort: `number` takes numbers and lines them up at the end, `date` takes ISO 8601 dates or date-times, and `link` takes absolute https URLs or `{ \"text\", \"href\" }`.","enum":["text","number","date","link"],"default":"text"},"format":{"type":"object","description":"How a `number` column writes its numbers.","properties":{"style":{"type":"string","enum":["decimal","percent","currency"],"default":"decimal"},"currency":{"type":"string","description":"An ISO 4217 code, like USD, with `style: currency`."},"maximumFractionDigits":{"type":"integer","minimum":0,"maximum":20}},"additionalProperties":false}},"required":["key","label"],"additionalProperties":false}},"rows":{"description":"The rows, each an object of the columns' keys to their values: a string, a number, `{ \"text\", \"href\" }` in a link column, or null for an empty cell. Or a path to such a list in the data model.","oneOf":[{"type":"array","items":{"type":"object","additionalProperties":{"oneOf":[{"type":"string"},{"type":"number"},{"type":"null"},{"type":"object","properties":{"text":{"type":"string"},"href":{"type":"string"}},"required":["text","href"],"additionalProperties":false}]}}},{"$ref":"common_types.json#/$defs/DataBinding"}]}},"required":["component","columns","rows"]},"Facts":{"type":"object","description":"Labels beside their values, as a description list, in one or two columns. Each value can have a short hint under it.","properties":{"component":{"const":"Facts"},"items":{"description":"The facts, in order: each a label, its value as text, and an optional hint like where it comes from. Or a path to such a list in the data model.","oneOf":[{"type":"array","items":{"type":"object","properties":{"label":{"type":"string","description":"What the fact is, like \"Weight\"."},"value":{"type":"string","description":"Its value as text, like \"1.24 kg\"."},"hint":{"type":"string","description":"A short line under the value, like \"With the battery in\"."}},"required":["label","value"],"additionalProperties":false}},{"$ref":"common_types.json#/$defs/DataBinding"}]},"columns":{"type":"integer","description":"How many columns the facts flow into. Two suit six or more short facts; a narrow screen shows one.","enum":[1,2],"default":1}},"required":["component","items"]}},"functions":{},"$defs":{"anyComponent":{"oneOf":[{"$ref":"#/components/Table"},{"$ref":"#/components/Facts"}]}}}

---END A2UI JSON SCHEMA---
<!-- prettier-ignore-end -->
