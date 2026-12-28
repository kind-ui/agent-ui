#!/usr/bin/env node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export function functionParameterDefaults(source, filename = "component.tsx") {
  const file = ts.createSourceFile(
    filename,
    source,
    ts.ScriptTarget.Latest,
    true,
    filename.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const errors = [];
  function isFunctionDefault(value) {
    while (
      value &&
      (ts.isParenthesizedExpression(value) ||
        ts.isAsExpression(value) ||
        ts.isTypeAssertionExpression(value) ||
        ts.isSatisfiesExpression(value) ||
        ts.isNonNullExpression(value))
    )
      value = value.expression;
    if (!value) return false;
    if (ts.isConditionalExpression(value))
      return isFunctionDefault(value.whenTrue) || isFunctionDefault(value.whenFalse);
    return ts.isArrowFunction(value) || ts.isFunctionExpression(value);
  }
  function binding(node) {
    if (isFunctionDefault(node.initializer)) {
      const { line, character } = file.getLineAndCharacterOfPosition(node.getStart(file));
      errors.push(
        `${filename}:${line + 1}:${character + 1}: move the function default for ${node.name.getText(file)} out of the parameter list (React Compiler lowerReorderableExpression).`,
      );
    }
    if (ts.isObjectBindingPattern(node.name) || ts.isArrayBindingPattern(node.name))
      for (const element of node.name.elements) if (ts.isBindingElement(element)) binding(element);
  }
  function visit(node) {
    if (ts.isFunctionLike(node) && node.parameters)
      for (const parameter of node.parameters) binding(parameter);
    ts.forEachChild(node, visit);
  }
  visit(file);
  return errors;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = fileURLToPath(new URL("../packages/agent-ui/src/react/", import.meta.url));
  const errors = readdirSync(root, { recursive: true })
    .filter((file) => /\.tsx?$/.test(file))
    .flatMap((file) => functionParameterDefaults(readFileSync(join(root, file), "utf8"), file));
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else console.log("React Compiler: no inline function defaults in React parameters.");
}
