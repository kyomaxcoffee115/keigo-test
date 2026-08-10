import { expect, test } from "@playwright/test";

test("AUTH-001 / AST-008: ログイン後に機材を検索し、検索条件を保存する", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("ユーザーID").fill("e2e.admin");
  await page.getByLabel("パスワード").fill("E2E-test-password-123");
  await page.getByRole("button", { name: "ログイン" }).click();
  await page.getByRole("button", { name: "機材台帳" }).click();
  await page
    .getByPlaceholder("機材ID・名称・メーカー・型番で検索")
    .fill("E2E Camera");
  await page.getByRole("button", { name: "検索" }).click();
  await expect(page.getByText("CG-900001")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept("E2E検索"));
  await page.getByRole("button", { name: "条件を保存" }).click();
  await expect(page.getByRole("option", { name: "E2E検索" })).toBeAttached();
});
