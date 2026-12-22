# Offline verification — Interactive Guide Maker

## Open the editor offline

Use the readable HTML asset from the GitHub release, or extract the release ZIP and open `dist/index.html` directly in a browser. The compressed HTML asset is another edition of the **editor**, not a sample guide. Inside the editor, **Save HTML** produces the file a reader needs. It opens on its own and also contains the editable source.

## Verification flow

1. Run the template build on Windows and open `dist/index.html` directly with `file://`.
2. Confirm the supplied favicon / upper-left icon is used and no external runtime request occurs. On desktop, the local-processing badge appears on the start screen, disappears without leaving a gap in the editor, and reappears when returning to the start screen. On phones it remains hidden in both places. Check that Home, Open HTML to edit, Document settings and Export HTML have readable labels and distinct hit targets at 650px, 320px and a normal desktop width.
3. With no draft, confirm the start screen offers New guide, Open HTML to edit, How-to guide, Inspection checklist, and Troubleshooting. Open each template and confirm it creates ordinary editable blocks.
4. From a non-empty guide, choose **Home**, then **Back to current guide** and confirm all changes remain. Return to Home and choose **New guide**; verify the current guide remains intact until replacement is confirmed.
5. Create a guide containing text, a Heading, a Step, an Image, and at least one interactive block.
6. Open Document settings and verify text size, content width, and Auto / Light / Dark theme update Preview and survive export/import.
7. Confirm image file selection, drag & drop, clipboard paste, replace, remove, Undo / Redo, reordering, auto-save, and Japanese / English switching still work.
8. On desktop, hover before/between/after blocks and confirm the compact `+` appears; open it and insert several block types at the selected index.
9. Drag an image over the editor and confirm the insertion line follows the intended before/between/after position. Drop and verify the Image block is inserted there. Drop directly onto an existing Image block and verify replacement behavior remains intact.
10. Choose **Export HTML** and confirm block count, referenced-image count, generated file size, and filename are shown.
11. Save the HTML and open it directly with `file://`. Confirm Contents, search, Checklist, Details, Tabs, code copy, image zoom, theme switching, and Print still work.
12. Confirm exported Contents do not show duplicated numbering such as `4. 1. Step 1`; Heading entries are unnumbered and Step entries are visually indented.
13. Inspect the exported source and confirm `<meta name="interactive-guide-maker" content="1">` exists.
14. Confirm the inert `#interactive-guide-source` element exists with `data-encoding="base64"`. Decode it and verify `signature: "interactive-guide-maker"`, `schemaVersion: 1`, document state, and referenced image assets are present.
15. Confirm viewer image elements are hydrated from the embedded asset payload and full image Base64 data is not duplicated into normal image `src` markup in the exported source.
16. Return to the editor, choose **Open HTML to edit**, select the exported file, and confirm title, blocks, tab contents, and images are restored.
17. Edit the restored guide and export again. Confirm the second exported HTML remains reopenable.
18. While a non-empty guide is open, import another compatible guide and confirm replacement is requested before the current guide changes.
19. Try a generic HTML file and confirm it is rejected without replacing the current guide.
20. Try a source payload with a higher `schemaVersion` and confirm it is rejected as a newer unsupported format.
21. Search for text inside a hidden Tab in the exported viewer and confirm selecting the result activates that Tab before navigation.
22. Test the editor, Export dialog, and exported viewer at 320px width and confirm there is no horizontal page scrolling.
23. Enter `Zero results   across sites` as paragraph text; export, open the copy offline, and search for `results`. Its result snippet must say `Zero results across sites`. Check uppercase and Japanese queries, no-match feedback and clearing the field. Repeat with a guide from an older compatible version by importing and re-exporting; the original file should be unchanged.
24. Save a draft, change its title, immediately reload before the next automatic save completes, and verify that the new title and remaining blocks return when recovery storage is available. Keep this separate from cases where both storage methods are denied or full: export the guide rather than relying on a disappearing draft.
25. In Japanese and English, open Help, scroll to the end and expand the app information. Compare the version and UTC time with the embedded metadata. Check the three Help dismissal paths (close button, Escape, click outside) and focus return. At 320px, the full title remains visible and the local-processing badge and desktop footer are hidden.
26. Inspect CSP in both editor build and exported viewer and confirm `connect-src 'none'`; confirm no external script, stylesheet, font, image, analytics, or telemetry dependency is present.


## Numbered screenshots and two-choice links

1. Add a PNG. Activate the image marking mode and click or tap next to a visible feature. Go back using only the keyboard, add a number at center and set X/Y and a short explanation. Delete the first number and confirm the second renumbers to 1. Test Undo and Redo.
2. Replace the PNG and confirm the numbers remain attached to the block. Remove the image and confirm the numbers clear. Undo and verify the image and numbers return. Resize from desktop to 320px and check that numbers follow the image and explanations remain readable.
3. Make three Steps. In the first, enable two choices, give each a label and point them to the remaining two Steps. Confirm the current Step is not listed in the destination select and that two choices cannot be exported with the same destination. Preview and follow each choice; then reorder destinations and confirm the same targets are reached. Delete a destination, check that export is blocked, then undo or set a valid target and export.
4. Open the downloaded HTML offline. Check that both links work, that the legend and numbers are visible, and that print preview does not clip them. Search for a marker explanation and a choice label. Re-import that HTML and confirm both features remain editable; reload and export again to check both routes. Confirm an older schema-1 guide with neither field still imports.

## Expected runtime network behavior

The app and exported viewer do not initiate runtime network requests. User-created links may navigate away only when the reader explicitly activates them. Opening an exported guide reads only the user-selected local HTML file.

## Outside the current scope

Freehand image drawing, persistent viewer checklist progress, and table blocks are not implemented.

## Mobile workspace checks

At 320px and 390px widths, verify:

- Structure / Edit / Preview bottom tabs switch without horizontal page scrolling.
- Add block opens the bottom sheet. Choose Image and cancel the file picker; the block count must not change. Then choose an actual PNG or JPEG and confirm it is visible in Edit and Preview.
- The bottom bar and Add Block action respect safe-area insets and do not cover the last editor control.
- Selecting a heading or step in Structure opens that block in Edit.
- Preview reflects title, blocks, images, tabs, details, code, and checklists without exporting first.
- Export, help, and confirmation dialogs remain fully scrollable with the software keyboard visible.
