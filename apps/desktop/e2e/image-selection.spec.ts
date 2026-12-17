import { test, expect, type Locator } from "@playwright/test";

const imageUrl = "https://images.example.test/selection.svg";
const target = "检查一下产出的报表是否有问题。";
const paragraph = `根据原始素材和要求，${target}`;

async function documentState(editor: Locator) {
  return editor.evaluate(async (el) => {
    const modulePath = "/node_modules/.vite/deps/@codemirror_view.js";
    const { EditorView } = await import(/* @vite-ignore */ modulePath);
    const view = EditorView.findFromDOM(el);
    const { from, to } = view.state.selection.main;
    return {
      text: view.state.doc.toString(),
      selected: view.state.sliceDoc(from, to),
    };
  });
}

for (const [context, preceding] of Object.entries({
  quote: "> 引用内容",
  nested: "> 外层引用\n>\n> > 内层引用",
  list: "- 列表首段\n\n  列表第二段",
})) {
  for (const withImage of [true, false]) {
    for (const direction of ["forward", "backward"] as const) {
      test(`${context}, image=${withImage}: select ${direction}`, async ({
        page,
      }, info) => {
        const source = `${preceding}\n\n${withImage ? `![](${imageUrl})\n` : ""}${paragraph}\n\n\n后续正文`;
        await page.route(imageUrl, (route) =>
          route.fulfill({
            contentType: "image/svg+xml",
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="780"><rect width="1200" height="780" fill="#9ac5dc"/></svg>',
          }),
        );
        // Cover wrapped text at the minimum window width as well as desktop.
        await page.setViewportSize(
          direction === "forward"
            ? { width: 1000, height: 760 }
            : { width: 580, height: 420 },
        );
        await page.goto("/?preview=1");
        const editor = page.getByRole("textbox", { name: "文档编辑器" });
        await editor.fill(source);
        await editor.press(
          `${process.platform === "darwin" ? "Meta" : "Control"}+End`,
        );
        if (withImage) {
          await expect
            .poll(() =>
              editor
                .locator("img")
                .evaluate((el: HTMLImageElement) => el.naturalWidth),
            )
            .toBe(1200);
        }
        const text = editor.getByText(paragraph, { exact: true });
        await text.scrollIntoViewIfNeeded();
        const points = await text.evaluate((el, target) => {
          const node = el.firstChild!;
          const content = node.textContent!;
          const point = (offset: number) => {
            const range = document.createRange();
            range.setStart(node, offset);
            range.collapse(true);
            const rect = range.getBoundingClientRect();
            return { x: rect.x + 0.5, y: rect.y + rect.height / 2 };
          };
          return [
            point(content.indexOf(target)),
            point(content.indexOf(target) + target.length),
          ];
        }, target);
        const [start, end] =
          direction === "forward" ? points : [...points].reverse();
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(end.x, end.y, { steps: 30 });
        await page.mouse.up();
        if (
          process.env.WTYPORA_IMAGE_SELECTION_EVIDENCE &&
          context === "quote" &&
          withImage
        ) {
          await page.screenshot({
            path: `${process.env.WTYPORA_IMAGE_SELECTION_EVIDENCE}/${info.project.name}-${direction}.png`,
          });
        }
        expect(await documentState(editor)).toEqual({
          text: source,
          selected: target,
        });
        await expect(
          page.getByRole("toolbar", { name: "文本格式" }),
        ).toBeVisible();
        if (withImage) await expect(editor.locator("img")).toBeVisible();
        // The measured line and its actual DOM must agree after activation too.
        const offset = await editor.evaluate(async (el, target) => {
          const modulePath = "/node_modules/.vite/deps/@codemirror_view.js";
          const { EditorView } = await import(/* @vite-ignore */ modulePath);
          const view = EditorView.findFromDOM(el);
          const pos = view.state.doc.toString().indexOf(target);
          const { node } = view.domAtPos(pos);
          const line = (
            node.nodeType === Node.TEXT_NODE
              ? node.parentElement
              : (node as Element)
          )!.closest(".cm-line")!;
          return (
            line.getBoundingClientRect().top -
            (view.documentTop + view.lineBlockAt(pos).top)
          );
        }, target);
        expect(Math.abs(offset)).toBeLessThan(1);
        await page.getByRole("button", { name: "源码", exact: true }).click();
        expect((await documentState(editor)).text).toBe(source);
      });
    }
  }
}
