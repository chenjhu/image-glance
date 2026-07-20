export const IMAGE_GLANCE_CLASS = "image-glance-thumbnail";
export const IMAGE_GLANCE_IMAGE_CLASS = "image-glance-thumbnail-image";

const BLOCKED_EVENTS = [
  "pointerdown",
  "mousedown",
  "mouseup",
  "click",
  "dblclick",
  "dragstart"
] as const;

export function createThumbnailElement(
  _doc: Document,
  source: string,
  alt: string
): HTMLSpanElement {
  const thumbnail = createSpan({
    cls: IMAGE_GLANCE_CLASS,
    attr: {
      role: "img",
      "aria-label": alt || "Image preview"
    }
  });

  const image = thumbnail.createEl("img", {
    cls: IMAGE_GLANCE_IMAGE_CLASS,
    attr: {
      src: source,
      alt
    }
  });
  image.draggable = false;

  const blockInteraction = (event: Event): void => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const eventName of BLOCKED_EVENTS) {
    thumbnail.addEventListener(eventName, blockInteraction, true);
  }

  return thumbnail;
}
