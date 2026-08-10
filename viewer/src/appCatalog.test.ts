import { describe, expect, it } from "vitest";

import { catalogApps } from "./appCatalog.js";

describe("アプリ一覧", () => {
  it("利用可能な主要アプリと今後のアプリを区別する", () => {
    expect(
      catalogApps
        .filter((app) => app.status === "available")
        .map((app) => app.id),
    ).toEqual([
      "assets",
      "asset_management",
      "reservations",
      "checkouts",
      "returns",
      "stocktakes",
      "procurement",
      "budgets",
      "maintenance",
      "operations",
      "reports",
      "admin",
    ]);
    expect(catalogApps.every((app) => app.status === "available")).toBe(true);
  });
});
