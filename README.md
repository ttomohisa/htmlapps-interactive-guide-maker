# Interactive Guide Maker

[日本語](README.ja.md) · [Open the editor](https://ttomohisa.github.io/htmlapps-interactive-guide-maker/) · [Download a release](https://github.com/ttomohisa/htmlapps-interactive-guide-maker/releases)

Make a guide with numbered steps, pictures and checklists, then give the reader a single HTML file. They can open it in a browser without the editor, an account or an internet connection. To revise the guide later, open that same file in the editor.

[![Projector troubleshooting guide with numbered image markers in the desktop editor](assets/screenshot-en.png)](https://ttomohisa.github.io/htmlapps-interactive-guide-maker/)

## Make your first guide

1. Choose **New guide** to start blank, or pick **How-to guide**, **Inspection checklist** or **Troubleshooting**. Give the guide a title.
2. Add a **Heading** for a section and a **Step** for each action. Use **Image** to choose a PNG, JPEG, WebP or GIF. You can also drop or paste images. Drag a block by its handle or use its **Move up / Move down** buttons.
3. On desktop, the outline jumps to a heading or step. To insert a block between two others, hover over or focus the insertion point and use **+**. On phones, switch between **Structure / Edit / Preview** at the bottom. In **Edit**, use **Add block → Image** to open the file picker without dragging.
4. Choose **Export HTML**. Check the filename, counts and generated size, then **Preview** in a separate tab or **Save HTML**. Send the saved file, not a link to your editor.
5. To revise it, select **Open HTML to edit** on the start screen or in the editor. An existing guide stays in place until you confirm replacement. Ordinary web pages are not editable guide files. **Home** takes you back to the start screen without clearing the current draft.

## Mark a screenshot or add a choice

- **Point out a control:** Add an Image block, turn on **Mark a spot on the image**, and click or tap the spot. Turn it on again to place another number. Add a short note to match the number. For keyboard entry, use **Add at center**, then adjust the X and Y percentages. The notes appear below the image in the guide.
- **Send readers to the right step:** In a Step block, turn on **Offer two choices for the next step**. Give each choice a label and send it to a different Step. For example, send “Picture appears” to setup and “Still no picture” to checking the cable. Each choice jumps within the same guide. If you delete a destination, fix that choice or turn the choices off to remove them before exporting. Use v1.1.0 or later when reopening guides that use these features.

[See the choices in phone preview](assets/screenshot-mobile.png)

## What readers can do

Headings and steps form a table of contents. Search includes text inside tabs and collapsed details, along with the notes for numbered images and the labels on choices. Readers can also tick checklist items, enlarge images, copy code and print. With two or more Details blocks they can expand or collapse them together. Checklist ticks and disclosure states last only for the current viewing session.

Use **Document settings** to set the guide's text size, width and initial theme. The editor has eleven block types: Paragraph, Heading, Step, Image, Callout, Checklist, Link, Details, Tabs, Code and Divider. On phones, **Preview** shows current edits without downloading a guide.

## Local drafts and backups

The editor saves a draft in the current browser (IndexedDB, with localStorage as a fallback). If storage is unavailable it can still export a guide. Clearing site data, using a different browser or moving the editor file can make a draft unavailable. **Save HTML** is the portable backup: it includes the editing data and referenced images. Imported HTML is read as data; the editor does not run its scripts.

The editor and exported viewer need no runtime CDN, analytics or external API. A link you add can still take the reader to its destination. To use the editor offline, download the regular HTML file from a release and open it directly, or extract the release ZIP and open `dist/index.html`.

**Using a guide made with an older version?** Open it in this editor and export a fresh copy to update the reader. Previously distributed files do not change on their own.

The screenshots, offline checks and release procedure are in the [source repository](https://github.com/ttomohisa/htmlapps-interactive-guide-maker), not in the offline ZIP.

## Development

Edit `src/index.template.html`, not the generated HTML. The canonical icon is `assets/favicon.svg`. There are no third-party runtime packages. The main browser targets are Chrome and Edge; Firefox, Safari and mobile browsers may differ in file and local-storage handling.

With Node.js 24 or later installed, run `build-standalone.bat` on Windows (or `pwsh -File ./build-standalone.ps1` with PowerShell 7). The normal build creates the readable `dist/index.html`, the gzip self-extracting `dist/index.self-extract.html`, and a root `interactive-guide-maker.html` identical to the readable build. `start-local.bat` opens the readable build. Use `pwsh -File ./scripts/check-repository.ps1` for the repository checks.

[Specification](APP_SPEC.md) · [Offline checks](VERIFY_OFFLINE.md) · [Changelog](CHANGELOG.md) · [Release procedure](docs/RELEASING.md) · [MIT license](LICENSE)

## Version and licensing

In Help, open **About this app** for the version, UTC build time, full app license and source address. This works even in a saved HTML file with no connection. **Copy version info** copies only public build details. Input and filenames stay out of the clipboard. The exported HTML includes the license for the viewer code. The original rights holders retain their rights in the supplied content.

## v1.1.1

Expose the active mobile view on toggle buttons and keep the footer clear of touch editing in landscape.

## v1.1.2

Show the new guide confirmation in the header. You can immediately add an image block and select a file on a phone.

## v1.1.3

The outline and editor now have distinct names for assistive technology.
