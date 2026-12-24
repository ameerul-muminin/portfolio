# portfolio

A wide, cloth-bound book on a desk, in 3D. Plain HTML, CSS and JavaScript with a copy of three.js in `lib/`. Nothing to install.

## Add designs

1. Drop pictures into `work/1-posters`, `work/2-type`, `work/3-photos` or `work/4-web`.
2. Run `node build.js`.

Every folder inside a section is a group, like `work/1-posters/3 Computer club`. Its pictures are kept together, three or four to a page, taped in like a journal, and the folder's name is written beside them. Pictures themselves are not named. Files and folders are ordered by the number they start with.
A folder with "drafts" in its name becomes one page of small prints. Of a long web page only the top is shown; click it for the rest. A section with no pictures is left out of the book.
Code projects, links and the about text are in `content.js`.

## Turning pages

Click or drag for one page. Hold a page, an arrow or an arrow key and the sheets keep coming. The stickyman is the i on the cover; opening the book makes him jump inside. He hops over a turning page and runs while you flip. `manFront` and `manRun` in `pages.js` draw him, `act` in `book.js` moves him.

## Look at it on your computer

Opening `index.html` directly will not work; browsers need a small server. Run `python3 -m http.server` in this folder and open http://localhost:8000.

## Files

`pages.js` draws what is on the pages, twice: once in colour and once as relief, so paper, prints and tape catch the light. `book.js` is the paper, cloth, light and turning.
