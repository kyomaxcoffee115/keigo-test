import { describe, expect, it } from "vitest";

import { assetCodeFromQr } from "./qr.js";

describe("CINEGU QR", () => {
  it("ラベルURLから機材IDを抽出する", () => {
    expect(assetCodeFromQr("https://equipment.example/?asset=CG-000123")).toBe(
      "CG-000123",
    );
  });
  it("機材IDの手入力を許可し、無関係なQRを拒否する", () => {
    expect(assetCodeFromQr("cg-000001")).toBe("CG-000001");
    expect(assetCodeFromQr("https://example.com/other")).toBe("");
  });
});
