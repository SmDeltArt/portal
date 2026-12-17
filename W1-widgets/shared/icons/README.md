# SmΔrt Shared Icons

Centralized SVG icon system for every widget in the SmΔrt collection.
Single sprite, single loader, custom element, theme-aware via `currentColor`.

## Quick start

```html
<script defer src="shared/smart-icons.js"></script>
...
<smart-icon
  name="random"
  size="16"
  data-info="scp.tooltip.randomColor"
></smart-icon>
```

Icons inherit text color (`currentColor`), so changing `color:` on any
ancestor retints them. They're `role="img"` out of the box, and they
integrate with `SmartInfoBubble` / `SmartI18n` through the usual
`data-info*` / `data-i18n*` attributes.

## Files

| Path               | Purpose                                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `smart-icons.svg`  | Sprite: `<symbol id="icon-xxx">` per icon. **Auto-generated.**                                                   |
| `smart-icons.json` | Manifest: `{name, viewBox, file}[]`. **Auto-generated.**                                                         |
| `smart-icons.css`  | CSS custom props `--smart-icon-<name>` as `mask-image` URIs (for `::before`/background use). **Auto-generated.** |
| `src/*.svg`        | Source files — one icon per file. **Edit these.**                                                                |

## Adding an icon

1. Drop a 24×24 SVG in `src/<name>.svg`.
2. Use `stroke="currentColor"` or `fill="currentColor"` for themeability.
3. No `<script>`, no `<foreignObject>`, no external `href`.
4. Run the build:
   ```powershell
   __actual_vs\tools\build-smart-icons.ps1
   ```
5. Use it: `<smart-icon name="mynewicon"></smart-icon>`.

## Alternative: CSS mask

For pseudo-elements that can't hold children:

```html
<link rel="stylesheet" href="shared/icons/smart-icons.css" />
```

```css
.my-toggle::before {
  content: "";
  display: inline-block;
  width: 14px;
  height: 14px;
  mask-image: var(--smart-icon-random);
  mask-size: contain;
  mask-repeat: no-repeat;
  background: currentColor;
}
```

## Runtime registration

For per-app icons that shouldn't live in the shared sprite:

```js
SmartIcons.whenReady().then(() => {
  SmartIcons.register(
    "my-dynamic",
    `<symbol id="icon-my-dynamic" viewBox="0 0 24 24"><path d="..."/></symbol>`,
  );
});
```
