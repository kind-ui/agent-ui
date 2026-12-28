import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { functionParameterDefaults } from "../check-react-compiler.mjs";
import { expand } from "../run-checks.mjs";

test("rejects function defaults in parameters, including nested bindings and wrappers", () => {
  const errors = functionParameterDefaults(`
    export function Row({ children = ({ text }) => <span>{text}</span> }: Props) {}
    const List = memo(({ renderItem = function(item) { return <Row {...item} />; } }) => null);
    const nested = ({ options: { render = (() => null) as Render } }) => null;
    function direct(render = () => null) {}
    function array([render = (() => null) satisfies Render]) {}
  `);
  assert.equal(errors.length, 5);
  assert.match(errors[0], /component\.tsx:2:\d+:.*children.*lowerReorderableExpression/);
});

test("allows shared defaults and body-local render fallbacks without treating JSX props as parameters", () => {
  assert.deepEqual(
    functionParameterDefaults(`
      const DEFAULT_CHILDREN: Props["children"] = ({ text }) => <span>{text}</span>;
      function Row({ children = DEFAULT_CHILDREN, count = 0 }: Props) { return children; }
      function Chip({ children, value }: Props) {
        const render = children === undefined ? (state) => <Remove value={value} /> : children;
        return <Part render={() => <span />} children={render} />;
      }
    `),
    [],
  );
});

test("rejects TypeScript assertions and conditional function defaults", () => {
  assert.equal(
    functionParameterDefaults("function row(render = <Render>(() => null)) {}", "row.ts").length,
    1,
  );
  assert.equal(
    functionParameterDefaults("function Row({ children = enabled ? (() => null) : fallback }) {}").length,
    1,
  );
  assert.deepEqual(functionParameterDefaults("function Row({ children = makeRenderer(() => null) }) {}"), []);
});

test("React sources have no function defaults that trigger the compiler bailout", () => {
  const result = spawnSync(process.execPath, ["scripts/check-react-compiler.mjs"], {
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
});

test("lint and check:fast run the compiler guard", () => {
  for (const target of ["lint", "check:fast"])
    assert.ok(expand(target).includes("lint:react-compiler"), target);
});
