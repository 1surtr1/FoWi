# FoWi Cobra Brand Asset

`cobra-source.png` is the approved original white-on-black cobra artwork (1-bit grayscale). `scripts/prepare-cobra-assets.py` derives two production variants:

- `public/fowi-cobra-logo.png`: white cobra with a real transparent alpha background for the application header and favicon.
- `build/icons/icon.png`, `icon.icns`, `icon.ico`: opaque black square with the white cobra centered on it for desktop application icons.

Regenerate both variants on macOS with:

```bash
python3 scripts/prepare-cobra-assets.py
```
