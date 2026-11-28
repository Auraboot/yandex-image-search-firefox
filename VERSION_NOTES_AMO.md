## Version notes for AMO submission

### Version 1.1.1
Fixes an issue in Firefox where choosing a local image closed the toolbar popup before the file was selected. Clicking the toolbar icon now opens the extension UI in a dedicated compact popup window so local file selection, drag-and-drop, clipboard paste, and URL search all work reliably. The add-on still sends the image to Yandex only after the user clicks **Искать**, and no analytics or browsing history is collected.

### Version 1.1.0
Adds reverse image search from a local image using Yandex Images. The popup supports selecting a file, drag-and-drop, pasting an image, and searching by image URL. The add-on sends the image to Yandex only after the user starts a search. No analytics or browsing history is collected.

### Reviewer checklist
No account or credentials are required to test this add-on. See `REVIEWER_NOTES.md` for test steps and data handling details.
