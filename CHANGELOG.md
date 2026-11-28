# Changelog

## 1.1.1
- Fixed local file selection closing the extension popup in Firefox (Mozilla toolbar popup focus bug) by opening the search UI in a dedicated compact popup window via `browser.windows.create`.
- Improved drag-and-drop, clipboard paste, and image file type detection; added inline error feedback and `Escape` shortcut to close.

## 1.1.0
- Added reverse image search from a local image using Yandex Images' upload endpoint.
- Added image URL search, drag-and-drop, and paste support in the popup.
- Declared that the add-on does not collect or retain user data.
- Added Firefox-compatible extension metadata.

## 1.0.0
- Initial version: popup shortcut to Yandex Images.
