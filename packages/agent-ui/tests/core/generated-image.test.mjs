import assert from "node:assert/strict";
import { test } from "node:test";
import { generatedImagePrimitive } from "@kind-ui/agent-ui/core";

test("an unknown status reads as ready, and numbers that aren't finite fall back", () => {
  const image = generatedImagePrimitive({
    alt: "x",
    src: "/image.png",
    status: "pending",
    progress: Number.NaN,
    width: Infinity,
  });
  assert.equal(image.get().phase, "loading");
  assert.equal(image.get().progress, undefined);
  assert.equal(image.get().width, 1024);
});

test("a ready image without a source isn't busy waiting for an image that cannot load", () => {
  const image = generatedImagePrimitive({ alt: "x", status: "ready" });
  const state = image.get();
  assert.equal(state.phase, "error");
  assert.match(image.api.errorMessage(state), /no image/i);
  assert.equal(generatedImagePrimitive.slots.root.attrs(state, image.part("root"))["aria-busy"], undefined);
  image.destroy();
});
test("the full size view opens only once the image has loaded", () => {
  const image = generatedImagePrimitive({ alt: "x", status: "generating", defaultOpen: true });
  assert.equal(image.get().open, false);
  assert.equal(image.api.setOpen(true), false);
  assert.equal(image.api.open, undefined);
});
