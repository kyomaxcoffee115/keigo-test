import { describe, expect, it } from "vitest";
import {
  roleIcon,
  roleIconFor,
  roleLabel,
  roleLabelFor,
  statusLabel,
} from "./presentation.js";

describe("画面表示用の変換", () => {
  it("機材状態を現場で読める日本語にする", () => {
    expect(statusLabel("checked_out")).toBe("持出中");
    expect(statusLabel("unknown")).toBe("unknown");
  });
  it("業務ロールに対応した表示とアイコンを返す", () => {
    expect(roleIcon(["asset_manager"])).toBe("🎬");
    expect(roleLabel(["purchaser_approver"])).toBe("購買・承認者");
    expect(roleIconFor("auditor")).toBe("🔎");
    expect(roleLabelFor("user")).toBe("一般利用者");
  });
});
