# Class 10 Science Practice Papers

The 2026–27 English NCERT Class 10 Science textbook has 13 chapters. This practice library covers their main topics with 63 original topic papers and 13 chapter reviews. Closely related NCERT subsections share a paper, with their section references shown in the catalogue. Each paper has five multiple-choice questions, two true/false questions and three short-answer questions for 13 marks.

## Open the website locally

From this folder, run the following command and open http://127.0.0.1:8000 in a browser.

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

The website is plain HTML, CSS and JavaScript. It fetches the catalogue and each selected paper over HTTP. Browser text entries are kept only while the current paper is open. The site grades objective answers and shows model answers for self-review of written responses.

## Download or import

Each paper has its own `{ "questions": [...] }` JSON file under `dist/papers/chapter-*`. The zip contains all 76 paper files in chapter folders. The chapter reviews reuse selected topic questions. The optional syllabus UUIDs are omitted because they depend on the destination question bank. Add actual UUIDs before importing if syllabus links are needed.

The separate `catalog.json` file is the website index. The paper files contain the answer keys for importing and self-study.

## Regenerate the papers

The source rows and topic mapping are under `content`. Rebuild with Node.js, then refresh the archive with PowerShell.

```powershell
node build-papers.mjs
Compress-Archive -Path dist/papers/chapter-* -DestinationPath dist/science-practice-papers.zip -Force
```

Coverage references are the [NCERT textbook contents](https://www.ncert.nic.in/textbook/pdf/jesc1ps.pdf#page=11), the [CBSE Science syllabus](https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart1/Science_SecP1_2026-27.pdf) and the [CBSE sample paper](https://cbseacademic.nic.in/web_material/SQP/ClassX_2026_27/Science-SQP.pdf).
