import { describe, expect, it } from "vitest";
import { avatarEmoji, statusLabel } from "./presentation.js";

describe("画面表示用の変換", () => {
  it("機材状態を現場で読める日本語にする", () => {
    expect(statusLabel("checked_out")).toBe("持出中");
    expect(statusLabel("unknown")).toBe("unknown");
  });
  it("にわとりを含む動物アイコンを返す", () => {
    expect(avatarEmoji("chicken")).toBe("🐔");
    expect(avatarEmoji("unknown")).toBe("🐾");
  });
});
