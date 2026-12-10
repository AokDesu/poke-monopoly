# Final presentation deck

`poke-monopoly-final-deck.pptx` (12 slides, 16:9, speaker notes) and its `.pdf` export. Visual direction: Overworld tabletop, using the game's own Fredoka and Nunito type and colour tokens. Part C policy-only slide (S09) and Part D Jev slides (S06 to S08) are kept separate and labelled.

- Spoken script: [`../slide-script.md`](../slide-script.md); each slide's paragraph and sources are embedded in the notes.
- Product frames in `frames/` are hand-built illustrations of the board, the demo-mode "What Jev chose" panel and the kill-switch panel. The Jev panel's probabilities are illustrative, not a recorded answer, and the slide says so.
- Rebuild: render `frames/*.html` with headless Chromium at 2x, then `python build_deck.py out.pptx` (needs `python-pptx`, and Fredoka and Nunito installed as system fonts), then `soffice --headless --convert-to pdf out.pptx`.
- Slide numbers are quoted from [`../final-report.md`](../final-report.md) and [`../spend-summary.md`](../spend-summary.md). Update both together if a result changes.
