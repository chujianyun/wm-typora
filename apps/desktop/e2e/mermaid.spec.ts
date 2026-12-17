import { expect, test } from "@playwright/test";

test("renders Mermaid fences and restores their source for editing", async ({
  page,
}) => {
  await page.goto("/?preview=1");
  const editor = page.getByRole("textbox", { name: "文档编辑器" });
  await editor.fill(
    [
      "```mermaid",
      "flowchart LR",
      "  accTitle: 订单流程",
      "  A[提交] --> B[完成]",
      "```",
      "",
      "~~~Mermaid",
      "sequenceDiagram",
      "  accTitle: 请求时序",
      "  客户端->>服务端: 请求",
      "~~~",
      "",
      "```mermaid",
      "not a diagram",
      "```",
      "",
      "末尾",
    ].join("\n"),
  );
  await editor.getByText("末尾", { exact: true }).click();

  const flowchart = editor.getByRole("img", { name: "订单流程" });
  const sequence = editor.getByRole("img", { name: "请求时序" });
  await expect(flowchart).toBeVisible();
  await expect(sequence).toBeVisible();
  await expect(editor.getByRole("status")).toContainText(
    "无法渲染 Mermaid 图表",
  );
  await expect(editor.locator("pre code")).toHaveText("not a diagram\n");

  await page.setViewportSize({ width: 580, height: 720 });
  expect(
    await page
      .locator(".cm-scroller")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await flowchart.click();
  await expect(editor.locator(".cm-code-line").first()).toHaveText(
    "```mermaid",
  );
  await expect(editor.locator(".cm-code-line").nth(3)).toHaveText(
    "  A[提交] --> B[完成]",
  );
  await expect(flowchart).toHaveCount(0);
  await expect(sequence).toBeVisible();

  await editor.getByText("末尾", { exact: true }).click();
  await expect(flowchart).toBeVisible();
});

test("Mermaid preview does not fetch diagram image URLs", async ({ page }) => {
  let requests = 0;
  await page.route("https://example.com/**", (route) => {
    requests++;
    return route.abort();
  });
  await page.goto("/?preview=1");
  const editor = page.getByRole("textbox", { name: "文档编辑器" });
  await editor.fill(
    '```mermaid\nflowchart LR\n  A@{ img: "https://example.com/chart.png", w: 40, h: 40 } --> B[完成]\n```\n\n末尾',
  );
  await editor.getByText("末尾", { exact: true }).click();
  await expect(editor.getByRole("status")).toContainText(
    "无法渲染 Mermaid 图表",
  );
  await expect(editor.locator("pre code")).toContainText("chart.png");
  expect(requests).toBe(0);
});
