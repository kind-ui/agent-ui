// The conformance cases this harness doesn't run, each with the reason, in the shape of A2UI's
// `conformance/allowed_skips.yaml`: by suite, then by case names or by the protocol versions a case states. An entry
// that matches no case fails the run, so a skip can't outlive its reason.

const V0 = "Protocol versions before 1.0 are outside the profile (design §5)";
const PROPERTY_TYPES =
  "Checks a component property against its catalog schema; the server validates property types before it sends " +
  "a message, and the client reads props defensively (design §5)";
const RPC = "callRendererFunction is A2UI RPC, outside the profile (design §5)";
const DATA_MODEL_V09 =
  "Asks for a v0.9 renderer data model; the profile reports v1.0 surfaces only (design §5)";

export const SKIPS = [
  { suite: "functions", protocolVersions: ["v0.9"], reason: V0 },
  {
    suite: "functions",
    cases: [
      "test_evaluate_function_required_string_valid",
      "test_evaluate_function_required_string_empty",
      "test_evaluate_function_required_null",
      "test_evaluate_function_required_array_valid",
      "test_evaluate_function_required_array_empty",
      "test_evaluate_function_required_object_empty",
      "test_evaluate_function_regex_match",
      "test_evaluate_function_regex_mismatch",
      "test_evaluate_function_email_valid",
      "test_evaluate_function_email_invalid_no_domain",
      "test_evaluate_function_email_invalid_single_char_tld",
      "test_evaluate_function_length_string_valid",
      "test_evaluate_function_length_string_too_short",
      "test_evaluate_function_length_string_too_long",
      "test_evaluate_function_length_array_count_valid",
      "test_evaluate_function_length_array_count_too_short",
      "test_evaluate_function_numeric_valid_float",
      "test_evaluate_function_numeric_valid_string",
      "test_evaluate_function_numeric_too_small",
      "test_evaluate_function_numeric_too_large",
      "test_evaluate_function_numeric_unparseable_string",
    ],
    reason:
      "States no version, which the suites read as v0.9, where a validation function returns a boolean; in v1.0 it " +
      "returns a ValidationResult, which the suite's v1.0 cases of the same functions check",
  },
  {
    suite: "functions",
    cases: ["test_evaluate_function_open_url_valid_https"],
    reason:
      "States no version (v0.9) and calls openUrl outside an action; v1.0 runs it only on a user's activation, " +
      "which the actions and url_security_policy suites check",
  },
  {
    suite: "expressions",
    cases: ["test_expr_null_keyword_argument_is_null"],
    reason:
      "The pinned @a2ui/web_core 0.18.0 ExpressionParser reads a `null` argument as an empty string; the parser is " +
      "web_core's, used as is (design §5, option d)",
  },
  {
    suite: "actions",
    cases: ["test_action_event_with_data_binding", "test_action_event_with_relative_scope"],
    reason: "States no version (v0.9) and binds with v0.9's `{path}`; the v1.0 cases bind with `@path`",
  },
  {
    suite: "actions",
    cases: ["test_action_function_call_local_mutation_no_event_dispatched"],
    reason:
      "Calls `incrementCounter`, a host function no catalog declares; custom functions are outside the profile",
  },
  {
    suite: "multi_catalog",
    cases: ["test_multi_catalog_version_mismatch_error"],
    reason:
      "Expects the error as soon as a surface is configured with catalogs of two protocol versions, before anything " +
      "names the other one; this renderer raises it when a surface, component or call names that catalog, which " +
      "test_v10_call_naming_catalog_of_other_protocol_version_errors checks",
  },
  {
    suite: "error_responses",
    cases: [
      "test_error_response_update_components_invalid_property_type",
      "test_error_response_update_components_extra_forbidden_property",
    ],
    reason: PROPERTY_TYPES,
  },
  {
    suite: "error_responses",
    cases: [
      "test_error_response_call_renderer_function_missing_call_function",
      "test_error_response_call_renderer_function_non_object_args",
      "test_error_response_call_renderer_function_missing_catalog_id",
    ],
    reason: RPC,
  },
  { suite: "error_responses", protocolVersions: ["v0.9"], reason: V0 },
  {
    suite: "validator_v1_0",
    cases: ["test_custom_catalog_1_0", "test_v10_unknown_component_property"],
    reason: PROPERTY_TYPES,
  },
  {
    suite: "validator_v1_0",
    cases: ["test_validator_1_0"],
    reason:
      "Checks a JSON Schema validator's issue details (`missing_field`, `type_mismatch` at `messages.0.version`); the " +
      "client reports one error with a JSON Pointer path, which the suite's other cases check",
  },
  { suite: "message_processor_v1_0", protocolVersions: ["v0.9.1"], reason: V0 },
  {
    suite: "message_processor_v1_0",
    cases: [
      "test_v10_get_renderer_data_model_excludes_surface_without_default_from_v09",
      "test_v10_get_renderer_data_model_filters_by_surface_protocol_version",
    ],
    reason: DATA_MODEL_V09,
  },
  {
    suite: "message_processor_v1_0",
    cases: ["test_v10_get_renderer_capabilities_inline_catalogs"],
    reason: "inlineCatalogs are outside the profile (design §5)",
  },
  {
    suite: "message_processor_v1_0",
    cases: ["test_v10_inline_catalog_id_and_metadata_standard_only_beside_inline_id"],
    reason:
      "Legacy transition rule for catalogs that inline ComponentCommon's `id` beside `catalogId` and `metadata`; " +
      "the server's agent SDK emits only `@` envelope keys",
  },
  { suite: "url_security_policy", protocolVersions: ["v0.9", "v0.9.1"], reason: V0 },
  {
    suite: "accessibility",
    all: true,
    reason:
      "Adapter suite: checks a rendered surface's accessibility tree and axe rules, so it runs in the browser " +
      "harness with the blocks (lane G2), as the harness guide records it headlessly",
  },
];

/** The reason a case isn't run, or `undefined` when it is; records which entries matched. */
export function skipper(suite, used) {
  return (testCase) => {
    const version = testCase.protocolVersion ?? testCase.catalog?.protocolVersion;
    for (const [i, entry] of SKIPS.entries()) {
      if (entry.suite !== suite) continue;
      const matches =
        entry.all || entry.cases?.includes(testCase.name) || entry.protocolVersions?.includes(version);
      if (!matches) continue;
      used.add(`${i}:${entry.all || entry.protocolVersions ? "*" : testCase.name}`);
      return entry.reason;
    }
    return undefined;
  };
}

/** Entries, or named cases in them, that matched no case. */
export function unused(used) {
  const missing = [];
  for (const [i, entry] of SKIPS.entries()) {
    if (entry.all || entry.protocolVersions) {
      if (!used.has(`${i}:*`)) missing.push(`${entry.suite}: ${entry.protocolVersions ?? "all"}`);
    } else
      for (const name of entry.cases) if (!used.has(`${i}:${name}`)) missing.push(`${entry.suite}#${name}`);
  }
  return missing;
}
