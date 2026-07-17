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
  doc: Document,
  source: string,
  alt: string
): HTMLSpanElement {
  const thumbnail = doc.createElement("span");
  thumbnail.className = IMAGE_GLANCE_CLASS;
  thumbnail.setAttribute("role", "img");
  thumbnail.setAttribute("aria-label", alt || "Image preview");

  const image = doc.createElement("img");
  image.className = IMAGE_GLANCE_IMAGE_CLASS;
  image.src = source;
  image.alt = alt;
  image.draggable = false;
  thumbnail.appendChild(image);

  const blockInteraction = (event: Event): void => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const eventName of BLOCKED_EVENTS) {
    thumbnail.addEventListener(eventName, blockInteraction, true);
  }

  return thumbnail;
}
