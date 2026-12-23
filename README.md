# portfolio

A wide, cloth-bound book on a desk, in 3D. Plain HTML, CSS and JavaScript with a copy of three.js in `lib/`. Nothing to install.

## Add designs

1. Drop pictures into `work/1-posters`, `work/2-type`, `work/3-photos` or `work/4-web`.
2. Run `node build.js`.

Files are ordered by name. `03 Night market.jpg` comes third and is captioned "Night market".
Most pictures get a page. Very wide ones run across both pages, long web pages are cut into columns, and more than six photos also get a contact sheet. A folder inside a section becomes one page with everything in it shown small, good for drafts. A section with no pictures is left out of the book.
Code projects, links and the about text are in `content.js`.

## Turning pages

Click or drag for one page. Hold a page, an arrow or an arrow key and the sheets keep coming, which makes the man in the corner run. He is drawn by `runner` in `pages.js`, one step per sheet.

## Look at it on your computer

Opening `index.html` directly will not work; browsers need a small server. Run `python3 -m http.server` in this folder and open http://localhost:8000.

## Files

`pages.js` draws what is printed. `book.js` is the paper, cloth, light and turning.
