# Languages

The game is written in English. `src/lang/hi/` holds the Hindi. The English line itself is the key, so there are no codes to look up, and a line without a translation simply shows in English.

## Where a line is translated
Only where it is shown: `h()`, `setText()` and `remade()` in `src/ui/dom.ts`, the canvas text of the HUD, and `speak()` in `src/lessons/words.ts`. Lessons, coaching and rules always work with the English line, so a translation can never change a mission. Do not call `t()` in `src/lessons`, `src/sim` or the rules of a mode (a test checks it).

In new screens use `h()` and `setText()`, never `textContent` or a bare string in `append()` or `replaceChildren()` (`textOf()` is for those). `confirm()` and canvas text need `t()`. A name that a person typed goes in as `asIs(name)`.

## Add the Hindi of new texts, for example after a merge
1. `npx vitest run test/lang`. The first test lists every text in the source without Hindi, with file and line.
2. Add the lines to a file in `src/lang/hi/`, or make a new one and add it to `src/lang/hi/index.ts`.
3. Run the test again. It also checks control words, bold marks and holes, and flies every mission to listen for English.
4. `npx vite build && node e2e/hindi.mjs pages` opens every menu page in Hindi and reports English words and text that does not fit at 320 px.

If the Hindi has to wait, put the folder in `LATER` in `test/lang/not-text.ts`, for example `'career/'`. The list is then printed and the test stays green. A string that no player reads goes into `NOT_TEXT` in the same file.

## How to write a key
- `` `Found ${a} of ${b}` `` has the key `'Found {1} of {2}'`. The Hindi may use the holes in any order. What was in a hole is translated too, if it is known.
- `{1:left=बाईं,right=दाईं}` gives other words for a hole in this line only.
- `{t+}`, `{arm}` and so on stay in the line. `{t+~}` means gently and `{t+.}` means a little: they replace "slowly", "gently" and "a little" behind the word in English. `{1~}` and `{1.}` do the same for a control word in a hole.
- A sentence that is put together from known sentences needs no key of its own.
- Small single words, such as the `name` of a load, are not on the list of the first test. The other tests and step 4 find them.

## Style of the Hindi
Spoken Hindi for a student, with आप. Words that pilots say stay: ड्रोन, थ्रॉटल, यॉ, पिच, रोल, बैटरी, मोटर. Keys and product names stay as printed. India rules must mean exactly the same as the English. Things of unknown gender (`{1}`) need a sentence that fits both.

## Another language
A folder like `hi/`, one line in `LANGS` and one in `FILES` in `src/lang/index.ts`, and what its letters need in `src/ui/language.css`. The letters come from the device. The texts are a file of their own that is loaded only when somebody chooses the language, and it is kept for use without internet like all other files.
