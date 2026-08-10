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
      "workflows",
      "reservations",
      "procurement",
      "maintenance",
      "operations",
      "admin",
    ]);
    expect(
      catalogApps.some(
        (app) => app.id === "reports" && app.status === "planned",
      ),
    ).toBe(true);
  });
});
