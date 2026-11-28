# Notes to Mozilla reviewers

This extension provides a user-triggered reverse-image search in Yandex Images.

- No reviewer account or credentials are required. The add-on does not require signing in to any website.
- To test: click the toolbar icon to open the extension's compact popup window (`browser.windows.create` with `type: "popup"`, used instead of a transient `default_popup` panel so Firefox's native file picker and drag-and-drop do not auto-close the UI), choose a local image (or paste/drop one), then click **Искать**. The add-on sends the selected image to `https://yandex.com/images/search` only after the user explicitly submits the search and opens the Yandex results page in the browser window.
- URL mode opens Yandex Images with the supplied image URL.
- The extension does not collect, store, or transmit browsing history, personal data, or analytics. For a local-file search, the image itself is sent to Yandex because that is the requested search provider and the core feature.
- The source code is included in this package and is not minified.
