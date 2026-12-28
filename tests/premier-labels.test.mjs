import { test } from "node:test";
import assert from "node:assert/strict";
import { endpointLabels } from "../src/data/rating-chart.ts";
test("eight equal or clustered end ratings remain individually labeled within the plot", () => {
  for (const y of [30, 170, 388]) {
    const rows = Array.from({ length: 8 }, (_, index) => ({
      player: { name: String(index) },
      points: [{ x: 400, y }],
    }));
    const labels = endpointLabels(rows, 30, 388);
    assert.equal(labels.length, 8);
    for (const [i, label] of labels.entries()) {
      assert.ok(label.y >= 30 && label.y <= 388);
      if (i) assert.ok(label.y - labels[i - 1].y >= 24);
    }
  }
});
