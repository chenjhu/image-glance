import {
  App,
  MarkdownRenderChild,
  Platform,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile
} from "obsidian";
import { createGlanceEditorExtension } from "./editor-extension";
import {
  createThumbnailElement,
  IMAGE_GLANCE_CLASS,
  IMAGE_GLANCE_IMAGE_CLASS
} from "./thumbnail";

interface ImageGlanceSettings {
  settingsVersion: number;
  thumbnailSize: number;
  previewWidth: number;
  previewHeight: number;
  borderRadius: number;
  enableReadingView: boolean;
  enableLivePreview: boolean;
  enableTapPreview: boolean;
}

const DEFAULT_SETTINGS: ImageGlanceSettings = {
  settingsVersion: 2,
  thumbnailSize: 28,
  previewWidth: 640,
  previewHeight: 480,
  borderRadius: 4,
  enableReadingView: true,
  enableLivePreview: true,
  enableTapPreview: true
};

const THUMBNAIL_SELECTOR = `.${IMAGE_GLANCE_CLASS}`;
const ROOT_CLASSES = [
  "image-glance-enabled",
  "image-glance-reading-enabled",
  "image-glance-live-preview-enabled"
];

export default class ImageGlancePlugin extends Plugin {
  settings: ImageGlanceSettings = DEFAULT_SETTINGS;
  private previewEl: HTMLDivElement | null = null;
  private activeThumbnail: HTMLElement | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.applySettings();
    this.addSettingTab(new ImageGlanceSettingTab(this.app, this));

    this.registerMarkdownPostProcessor((element, context) => {
      context.addChild(new ImageGlanceReadingChild(element, this));
    });
    this.registerEditorExtension(
      createGlanceEditorExtension({
        isEnabled: () => this.settings.enableLivePreview,
        resolveImageSource: (linkPath, sourcePath) =>
          this.resolveImageSource(linkPath, sourcePath)
      })
    );

    this.registerDomEvent(document, "pointerover", this.handlePointerOver);
    this.registerDomEvent(document, "pointerout", this.handlePointerOut);
    this.registerDomEvent(window, "pointerdown", this.handleDesktopInteraction, true);
    this.registerDomEvent(window, "mousedown", this.handleDesktopInteraction, true);
    this.registerDomEvent(window, "mouseup", this.handleDesktopInteraction, true);
    this.registerDomEvent(window, "click", this.handleClick, true);
    this.registerDomEvent(window, "dblclick", this.handleDesktopInteraction, true);
    this.registerDomEvent(window, "dragstart", this.handleDesktopInteraction, true);
    this.registerDomEvent(document, "scroll", this.hidePreview, true);
    this.registerDomEvent(window, "resize", this.hidePreview);
  }

  onunload(): void {
    this.hidePreview();
    document.body.classList.remove(...ROOT_CLASSES);
    document.body.style.removeProperty("--image-glance-thumbnail-size");
    document.body.style.removeProperty("--image-glance-preview-width");
    document.body.style.removeProperty("--image-glance-preview-height");
    document.body.style.removeProperty("--image-glance-radius");
  }

  async loadSettings(): Promise<void> {
    const stored = (await this.loadData()) as Partial<ImageGlanceSettings> | null;
    this.settings = {
      settingsVersion: DEFAULT_SETTINGS.settingsVersion,
      thumbnailSize: stored?.thumbnailSize ?? DEFAULT_SETTINGS.thumbnailSize,
      previewWidth: stored?.previewWidth ?? DEFAULT_SETTINGS.previewWidth,
      previewHeight: stored?.previewHeight ?? DEFAULT_SETTINGS.previewHeight,
      borderRadius: stored?.borderRadius ?? DEFAULT_SETTINGS.borderRadius,
      enableReadingView:
        stored?.enableReadingView ?? DEFAULT_SETTINGS.enableReadingView,
      enableLivePreview:
        stored?.enableLivePreview ?? DEFAULT_SETTINGS.enableLivePreview,
      enableTapPreview:
        stored?.enableTapPreview ?? DEFAULT_SETTINGS.enableTapPreview
    };

    if ((stored?.settingsVersion ?? 1) < 2) {
      this.settings.previewWidth = DEFAULT_SETTINGS.previewWidth;
      this.settings.previewHeight = DEFAULT_SETTINGS.previewHeight;
      await this.saveData(this.settings);
    }
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.applySettings();
    this.app.workspace.updateOptions();
  }

  applySettings(): void {
    const body = document.body;
    body.classList.add("image-glance-enabled");
    body.classList.toggle(
      "image-glance-reading-enabled",
      this.settings.enableReadingView
    );
    body.classList.toggle(
      "image-glance-live-preview-enabled",
      this.settings.enableLivePreview
    );
    body.style.setProperty(
      "--image-glance-thumbnail-size",
      `${this.settings.thumbnailSize}px`
    );
    body.style.setProperty(
      "--image-glance-preview-width",
      `${this.settings.previewWidth}px`
    );
    body.style.setProperty(
      "--image-glance-preview-height",
      `${this.settings.previewHeight}px`
    );
    body.style.setProperty(
      "--image-glance-radius",
      `${this.settings.borderRadius}px`
    );
    this.hidePreview();
  }

  processReadingView(root: HTMLElement): void {
    if (!this.settings.enableReadingView) {
      return;
    }

    const candidates = new Set<HTMLElement>();
    if (root.matches(".image-embed, img")) {
      candidates.add(root);
    }
    root
      .querySelectorAll<HTMLElement>(".image-embed, img")
      .forEach((candidate) => candidates.add(candidate));

    for (const candidate of candidates) {
      if (candidate.closest(THUMBNAIL_SELECTOR)) {
        continue;
      }

      if (
        candidate instanceof HTMLImageElement &&
        candidate.parentElement?.closest(".image-embed")
      ) {
        continue;
      }

      const image =
        candidate instanceof HTMLImageElement
          ? candidate
          : candidate.querySelector<HTMLImageElement>("img");
      if (!image || !this.hasGlanceMarker(candidate, image)) {
        continue;
      }

      const source = image.currentSrc || image.src;
      if (!source) {
        continue;
      }

      const thumbnail = createThumbnailElement(
        candidate.ownerDocument,
        source,
        this.getPreviewAlt(candidate, image)
      );
      candidate.replaceWith(thumbnail);
    }
  }

  private hasGlanceMarker(
    candidate: HTMLElement,
    image: HTMLImageElement
  ): boolean {
    const marker = candidate.getAttribute("alt") ?? image.alt;
    return /(?:^|\|)glance$/i.test(marker.trim());
  }

  private getPreviewAlt(
    candidate: HTMLElement,
    image: HTMLImageElement
  ): string {
    const sourcePath = candidate.getAttribute("src");
    if (sourcePath) {
      return sourcePath.split("/").pop() ?? "Image preview";
    }
    const alt = image.alt.replace(/(?:^|\|)glance$/i, "").trim();
    return alt || "Image preview";
  }

  private resolveImageSource(
    rawLinkPath: string,
    sourcePath: string
  ): string | null {
    const linkPath = rawLinkPath.trim().replace(/^<|>$/g, "");
    if (/^(?:https?:|data:|app:)/i.test(linkPath)) {
      return linkPath;
    }

    const withoutSubpath = linkPath.split("#", 1)[0];
    if (!withoutSubpath) {
      return null;
    }

    const file = this.app.metadataCache.getFirstLinkpathDest(
      withoutSubpath,
      sourcePath
    );
    return file instanceof TFile ? this.app.vault.getResourcePath(file) : null;
  }

  private readonly handlePointerOver = (event: PointerEvent): void => {
    if (event.pointerType === "touch") {
      return;
    }

    const thumbnail = this.findThumbnail(event.target);
    if (!thumbnail || thumbnail === this.activeThumbnail) {
      return;
    }
    this.showPreview(thumbnail);
  };

  private readonly handlePointerOut = (event: PointerEvent): void => {
    if (!this.activeThumbnail || event.pointerType === "touch") {
      return;
    }

    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && this.activeThumbnail.contains(nextTarget)) {
      return;
    }
    this.hidePreview();
  };

  private readonly handleDesktopInteraction = (event: MouseEvent): void => {
    if (Platform.isMobile || !this.findThumbnail(event.target)) {
      return;
    }
    this.consumeEvent(event);
  };

  private readonly handleClick = (event: MouseEvent): void => {
    const thumbnail = this.findThumbnail(event.target);
    if (!thumbnail) {
      if (Platform.isMobile) {
        this.hidePreview();
      }
      return;
    }

    this.consumeEvent(event);
    if (!Platform.isMobile) {
      return;
    }

    if (!this.settings.enableTapPreview) {
      this.hidePreview();
      return;
    }

    if (thumbnail === this.activeThumbnail) {
      this.hidePreview();
    } else {
      this.showPreview(thumbnail);
    }
  };

  private findThumbnail(target: EventTarget | null): HTMLElement | null {
    return target instanceof Element
      ? target.closest<HTMLElement>(THUMBNAIL_SELECTOR)
      : null;
  }

  private getImage(thumbnail: HTMLElement): HTMLImageElement | null {
    return thumbnail.querySelector<HTMLImageElement>(
      `.${IMAGE_GLANCE_IMAGE_CLASS}`
    );
  }

  private consumeEvent(event: Event): void {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  private showPreview(thumbnail: HTMLElement): void {
    const sourceImage = this.getImage(thumbnail);
    if (!sourceImage?.currentSrc && !sourceImage?.src) {
      return;
    }

    this.hidePreview();
    this.activeThumbnail = thumbnail;
    thumbnail.classList.add("image-glance-active");

    const doc = thumbnail.ownerDocument;
    const preview = doc.createElement("div");
    preview.className = "image-glance-preview";
    preview.setAttribute("role", "img");
    preview.setAttribute("aria-label", sourceImage.alt || "Image preview");
    preview.style.visibility = "hidden";

    const image = doc.createElement("img");
    image.className = "image-glance-preview-image";
    image.alt = sourceImage.alt;
    image.src = sourceImage.currentSrc || sourceImage.src;
    preview.appendChild(image);
    doc.body.appendChild(preview);

    this.previewEl = preview;
    const position = (): void => this.positionPreview(thumbnail);
    image.addEventListener("load", position, { once: true });
    doc.defaultView?.requestAnimationFrame(position);
  }

  private positionPreview(thumbnail: HTMLElement): void {
    if (!this.previewEl || thumbnail !== this.activeThumbnail) {
      return;
    }

    const win = thumbnail.ownerDocument.defaultView;
    if (!win) {
      return;
    }

    const gap = 10;
    const edge = 8;
    const anchor = thumbnail.getBoundingClientRect();
    const previewRect = this.previewEl.getBoundingClientRect();

    let left = anchor.left;
    if (left + previewRect.width > win.innerWidth - edge) {
      left = win.innerWidth - previewRect.width - edge;
    }
    left = Math.max(edge, left);

    let top = anchor.bottom + gap;
    if (top + previewRect.height > win.innerHeight - edge) {
      top = anchor.top - previewRect.height - gap;
    }
    top = Math.max(edge, top);

    this.previewEl.style.left = `${left}px`;
    this.previewEl.style.top = `${top}px`;
    this.previewEl.style.visibility = "visible";
  }

  private readonly hidePreview = (): void => {
    this.activeThumbnail?.classList.remove("image-glance-active");
    this.activeThumbnail = null;
    this.previewEl?.remove();
    this.previewEl = null;
  };
}

class ImageGlanceReadingChild extends MarkdownRenderChild {
  private observer: MutationObserver | null = null;

  constructor(
    containerEl: HTMLElement,
    private readonly plugin: ImageGlancePlugin
  ) {
    super(containerEl);
  }

  onload(): void {
    this.plugin.processReadingView(this.containerEl);
    this.observer = new MutationObserver(() => {
      this.plugin.processReadingView(this.containerEl);
    });
    this.observer.observe(this.containerEl, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["alt", "src"]
    });
  }

  onunload(): void {
    this.observer?.disconnect();
    this.observer = null;
  }
}

class ImageGlanceSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: ImageGlancePlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Thumbnail size")
      .setDesc("Size of marked inline thumbnails in pixels.")
      .addSlider((slider) =>
        slider
          .setLimits(16, 64, 2)
          .setDynamicTooltip()
          .setValue(this.plugin.settings.thumbnailSize)
          .onChange(async (value) => {
            this.plugin.settings.thumbnailSize = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Preview width")
      .setDesc("Maximum hover preview width in pixels.")
      .addSlider((slider) =>
        slider
          .setLimits(320, 1000, 20)
          .setDynamicTooltip()
          .setValue(this.plugin.settings.previewWidth)
          .onChange(async (value) => {
            this.plugin.settings.previewWidth = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Preview height")
      .setDesc("Maximum hover preview height in pixels.")
      .addSlider((slider) =>
        slider
          .setLimits(240, 800, 20)
          .setDynamicTooltip()
          .setValue(this.plugin.settings.previewHeight)
          .onChange(async (value) => {
            this.plugin.settings.previewHeight = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Corner radius")
      .setDesc("Roundness of thumbnails and previews in pixels.")
      .addSlider((slider) =>
        slider
          .setLimits(0, 16, 1)
          .setDynamicTooltip()
          .setValue(this.plugin.settings.borderRadius)
          .onChange(async (value) => {
            this.plugin.settings.borderRadius = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Reading view")
      .setDesc("Render marked images as Image Glance thumbnails in reading view.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableReadingView)
          .onChange(async (value) => {
            this.plugin.settings.enableReadingView = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Live Preview")
      .setDesc("Render marked images as Image Glance widgets in Live Preview.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableLivePreview)
          .onChange(async (value) => {
            this.plugin.settings.enableLivePreview = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Tap to preview on mobile")
      .setDesc("Tap a marked thumbnail to open or close its larger preview.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableTapPreview)
          .onChange(async (value) => {
            this.plugin.settings.enableTapPreview = value;
            await this.plugin.saveSettings();
          })
      );
  }
}
