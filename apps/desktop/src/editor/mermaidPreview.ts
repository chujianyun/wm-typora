import type { EditorView } from "@codemirror/view";
import type { MermaidRenderer } from "./mermaidRuntime";

let renderer: Promise<MermaidRenderer> | undefined;

function loadRenderer() {
  // Mermaid's layouts query their own document while measuring the SVG. Load
  // the engine in a document whose CSP blocks diagram-supplied resources.
  return (renderer ??= new Promise<MermaidRenderer>((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.style.cssText =
      "position:fixed;left:-10000px;top:0;width:1024px;visibility:hidden;";
    frame.src = new URL("mermaid.html", document.baseURI).href;
    frame.addEventListener(
      "load",
      () => {
        const child = frame.contentWindow as
          (Window & { renderMermaidDiagram?: MermaidRenderer }) | null;
        if (child?.renderMermaidDiagram) resolve(child.renderMermaidDiagram);
        else {
          frame.remove();
          renderer = undefined;
          reject(new Error("Mermaid renderer is unavailable"));
        }
      },
      { once: true },
    );
    document.body.append(frame);
  }));
}

async function diagramImage(svg: string) {
  // Display the result as an image, keeping diagram DOM and links inert.
  const diagram = new DOMParser().parseFromString(svg, "image/svg+xml");
  const element = diagram.documentElement;
  if (element.localName !== "svg") throw new Error("Mermaid SVG is invalid");
  const [, , width, height] = (element.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (width > 0 && height > 0) {
    element.setAttribute("width", String(width));
    element.setAttribute("height", String(height));
  }
  const image = document.createElement("img");
  image.alt = element.querySelector("title")?.textContent || "Mermaid 图表";
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(element))}`;
  await image.decode();
  return image;
}

export async function renderMermaidPreview(
  host: HTMLElement,
  view: EditorView,
) {
  const fallback = host.querySelector("pre")!;
  const status = host.querySelector(".mermaid-status")!;
  try {
    const render = await loadRenderer();
    if (!host.isConnected) return;
    const svg = await render(fallback.textContent ?? "");
    if (!host.isConnected) return;
    const image = await diagramImage(svg);
    if (!host.isConnected) return;
    host.replaceChildren(image);
  } catch {
    if (!host.isConnected) return;
    status.textContent = "无法渲染 Mermaid 图表，点击此处编辑源码。";
    fallback.hidden = false;
  }
  view.requestMeasure();
}
