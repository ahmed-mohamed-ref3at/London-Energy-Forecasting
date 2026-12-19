# Hindcast London — Icon System v2

A unified icon asset pack for the Hindcast London visual identity.

## Approved visual language
- Primary cyan: `#32E6E8`
- Deep navy: `#061B2A`
- Dark teal: `#073447`
- Gold: `#FFD34E`
- Mint / success: `#4BE0A2`
- Soft white: `#E8F4FF`

The icon set uses clean outlined forms, rounded caps and joins, restrained glow, and selective gold accents.
Purple accents in the supplied set have been remapped to the primary cyan family to better match the approved London Midnight Energy theme.

## Folders
- `SVG/` — editable, scalable vector icons (preferred for the web app).
- `PNG/` — transparent PNG versions for previews and contexts that need raster assets.
- `icon_contact_sheet.png` — original contact sheet reference.

## Usage guidance
- Navigation and general analytics: cyan.
- Energy, forecast, and selected emphasis: cyan with restrained gold accents.
- Positive / verified states: mint.
- Neutral information: soft white or muted blue-gray.
- Avoid emoji icons, mixed icon families, heavy glow, and arbitrary per-page colors.
- Keep icon sizing consistent: 16 px (inline), 20 px (controls), 24 px (navigation), 32 px (feature cards).

## Light and dark themes
Keep the same icon assets in both themes. Use CSS filters or theme-aware SVG variants only when contrast requires it; do not recolor icons ad hoc per component.

## Additional UI icons
The following five icons were added for the Campaign Planner and Performance flows:
- `compare` — strategy comparison
- `campaign` — campaign actions and outreach
- `replay` — replay a historical day or simulation
- `help` — contextual help and guidance
- `close` — dismiss dialogs and overlays

Each is available in both `SVG/` and `PNG/`. SVG is preferred for the web interface.
