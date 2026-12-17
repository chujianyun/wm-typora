import mermaid from "mermaid";

const maxTextSize = 25_000;
let nextId = 0;

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  suppressErrorRendering: true,
  htmlLabels: false,
  maxTextSize,
  maxEdges: 250,
  secure: [
    "secure",
    "startOnLoad",
    "securityLevel",
    "suppressErrorRendering",
    "htmlLabels",
    "dompurifyConfig",
    "maxTextSize",
    "maxEdges",
  ],
});

async function renderMermaidDiagram(source: string) {
  if (source.length > maxTextSize)
    throw new Error("Mermaid source is too long");
  const { svg } = await mermaid.render(`wtypora-mermaid-${++nextId}`, source);
  return svg;
}

export type MermaidRenderer = typeof renderMermaidDiagram;
Object.assign(window, { renderMermaidDiagram });
