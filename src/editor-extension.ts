import {
  Prec,
  RangeSetBuilder,
  StateField,
  type EditorState,
  type Extension
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType
} from "@codemirror/view";
import { editorInfoField, editorLivePreviewField } from "obsidian";
import {
  createThumbnailElement,
  IMAGE_GLANCE_CLASS,
  IMAGE_GLANCE_IMAGE_CLASS
} from "./thumbnail";

interface GlanceEditorHost {
  isEnabled(): boolean;
  resolveImageSource(linkPath: string, sourcePath: string): string | null;
}

interface GlanceMatch {
  from: number;
  to: number;
  linkPath: string;
  alt: string;
  block: boolean;
}

const GLANCE_PATTERN =
  /!\[\[([^|\]\n]+)\|glance\]\]|!\[(?:glance|([^\]\n]+?)\|glance)\]\(([^)\n]+)\)/gi;

class GlanceImageWidget extends WidgetType {
  constructor(
    private readonly source: string,
    private readonly alt: string
  ) {
    super();
  }

  eq(other: GlanceImageWidget): boolean {
    return other.source === this.source && other.alt === this.alt;
  }

  toDOM(view: EditorView): HTMLElement {
    return createThumbnailElement(view.dom.ownerDocument, this.source, this.alt);
  }

  ignoreEvent(): boolean {
    return true;
  }
}

export function createGlanceEditorExtension(
  host: GlanceEditorHost
): Extension {
  const field = StateField.define<DecorationSet>({
    create(state): DecorationSet {
      return buildDecorations(state, host);
    },
    update(decorations, transaction): DecorationSet {
      if (
        !transaction.docChanged &&
        transaction.selection === undefined &&
        !transaction.reconfigured
      ) {
        return decorations;
      }
      return buildDecorations(transaction.state, host);
    },
    provide(field) {
      return EditorView.decorations.from(field);
    }
  });
  return [Prec.highest(field), nativeBlockDecorator];
}

const nativeBlockDecorator = ViewPlugin.fromClass(
  class {
    private readonly observer: MutationObserver;

    constructor(private readonly view: EditorView) {
      this.decorate();
      this.observer = new MutationObserver(() => this.decorate());
      this.observer.observe(view.dom, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["alt", "src"]
      });
    }

    update(update: ViewUpdate): void {
      if (update.docChanged || update.viewportChanged) {
        this.decorate();
      }
    }

    destroy(): void {
      this.observer.disconnect();
    }

    private decorate(): void {
      const nativeEmbeds = Array.from(
        this.view.dom.querySelectorAll<HTMLElement>(".image-embed")
      );
      nativeEmbeds.forEach((embed) => {
        const image = embed.querySelector("img") as HTMLImageElement | null;
        const marker = embed.getAttribute("alt") ?? image?.alt ?? "";
        const marked = /(?:^|\|)glance$/i.test(marker.trim());
        embed.classList.toggle(IMAGE_GLANCE_CLASS, marked);
        image?.classList.toggle(IMAGE_GLANCE_IMAGE_CLASS, marked);
        if (marked) {
          embed.setAttribute("role", "img");
          embed.setAttribute(
            "aria-label",
            image?.getAttribute("src")?.split("/").pop() ?? "Image preview"
          );
          image?.setAttribute("draggable", "false");
        }
      });
    }
  }
);

function buildDecorations(
  state: EditorState,
  host: GlanceEditorHost
): DecorationSet {
  if (
    !host.isEnabled() ||
    state.field(editorLivePreviewField, false) !== true
  ) {
    return Decoration.none;
  }

  const sourcePath = state.field(editorInfoField, false)?.file?.path ?? "";
  const builder = new RangeSetBuilder<Decoration>();
  for (const match of findGlanceMatches(state)) {
    if (selectionTouches(state, match.from, match.to)) {
      continue;
    }

    const source = host.resolveImageSource(match.linkPath, sourcePath);
    if (!source) {
      continue;
    }

    builder.add(
      match.from,
      match.to,
      Decoration.replace({
        widget: new GlanceImageWidget(source, match.alt),
        inclusive: false,
        block: match.block
      })
    );
  }
  return builder.finish();
}

function findGlanceMatches(state: EditorState): GlanceMatch[] {
  const matches: GlanceMatch[] = [];
  let activeFence: { character: string; length: number } | null = null;

  for (let lineNumber = 1; lineNumber <= state.doc.lines; lineNumber += 1) {
    const line = state.doc.line(lineNumber);
    const fence = line.text.match(/^\s*(?:>\s*)?(`{3,}|~{3,})/);
    if (fence?.[1]) {
      const run = fence[1];
      if (!activeFence) {
        activeFence = { character: run[0] ?? "`", length: run.length };
      } else if (
        run[0] === activeFence.character &&
        run.length >= activeFence.length
      ) {
        activeFence = null;
      }
      continue;
    }
    if (activeFence) {
      continue;
    }

    GLANCE_PATTERN.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = GLANCE_PATTERN.exec(line.text)) !== null) {
      if (isInsideInlineCode(line.text, match.index)) {
        continue;
      }

      const linkPath = match[1] ?? match[3];
      if (!linkPath) {
        continue;
      }
      const alt = match[2]?.trim() || linkPath.split("/").pop() || "Image preview";
      matches.push({
        from: line.from + match.index,
        to: line.from + match.index + match[0].length,
        linkPath,
        alt,
        block: line.text.trim() === match[0]
      });
    }
  }
  return matches;
}

function isInsideInlineCode(text: string, position: number): boolean {
  let delimiterLength = 0;
  let index = 0;
  while (index < position) {
    if (text[index] !== "`") {
      index += 1;
      continue;
    }

    let runLength = 1;
    while (text[index + runLength] === "`") {
      runLength += 1;
    }
    if (delimiterLength === 0) {
      delimiterLength = runLength;
    } else if (runLength === delimiterLength) {
      delimiterLength = 0;
    }
    index += runLength;
  }
  return delimiterLength !== 0;
}

function selectionTouches(state: EditorState, from: number, to: number): boolean {
  return state.selection.ranges.some(
    (range) => range.from <= to && range.to >= from
  );
}
