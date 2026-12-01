import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runJob } from "../storefront/builder.ts";
import { tempWorkspace } from "./helpers.ts";

describe("storefront video jobs", () => {
  it("run in their own process, so the web server keeps answering, and their error comes back to the builder", async () => {
    const ws = tempWorkspace();
    let ticks = 0;
    const timer = setInterval(() => ticks++, 10);
    try {
      await assert.rejects(runJob({ kind: "captions", root: ws.root, llm: "gemini", slug: "no-such-channel", episode: "2026-01-01-x" }), (err: Error) => {
        assert.doesNotMatch(err.message, /without a result/, "the child's own error, not a crash");
        assert.match(err.message, /no-such-channel/);
        return true;
      });
    } finally {
      clearInterval(timer);
    }
    assert.ok(ticks > 0, "this process's event loop ran while the job worked");
  });
});
