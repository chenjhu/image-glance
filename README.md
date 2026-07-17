# Image Glance

Image Glance keeps selected images from interrupting the flow of a note. Only
images marked with `glance` become compact inline thumbnails; all other images
keep Obsidian's normal rendering.

## Usage

For a wiki image embed, add `|glance`:

```markdown
Text before ![[image.png|glance]] text after.
```

For a standard Markdown image, use `glance` as the alt text:

```markdown
Text before ![glance](image.png) text after.
```

An optional description can appear before the marker:

```markdown
![Diagram description|glance](diagram.png)
```

Unmarked images remain unchanged:

```markdown
![[image.png]]
![Normal image](image.png)
```

## Current behavior

- Opt-in compact thumbnails in Reading view and Live Preview.
- Custom widget rendering isolates marked images from Obsidian's native image
  click and resize behavior.
- A 640 × 480 default hover preview that does not reflow note text.
- Preview positioning that stays inside the current window.
- Optional mobile tap preview.
- Configurable thumbnail size, preview bounds, and corner radius.
- No network requests, telemetry, vault scanning, or Markdown modification.
- Moving the Live Preview cursor into marked syntax reveals the Markdown so it
  can be edited normally.

To keep a thumbnail directly after text, put the image embed on the same
Markdown line as that text.

## Development

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
```

Copy `main.js`, `manifest.json`, and `styles.css` into:

```text
<your-vault>/.obsidian/plugins/image-glance/
```

Then reload Obsidian and enable **Image Glance** under **Community plugins**.
Do development in a test vault rather than your main vault.

## License

[MIT](LICENSE)
