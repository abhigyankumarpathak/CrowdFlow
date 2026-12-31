# Import from a picture: test log

CrowdFlow never reads pictures itself. An organizer's own AI chat reads the picture and writes a `crowdflow-venue.json` file, and CrowdFlow checks that file. So the import is only as good as the chat's reading, and this page records how well that works on real pictures.

## What's already tested in code

`src/lib/venueFile.test.js` covers the file checks with hand-written files:
- a valid file, and a reply wrapped in prose or a code block
- broken JSON, a wrong format or version, and a file that is too large
- pieces outside the room, too many places, and unknown kinds
- a missing exit, several problems at once, and the fix request
- odd characters in names, unknown fields, staff and event numbers, visitor paths, and rescaling to a real width
- the prompt naming every kind, and its example file being valid

The whole flow was also run in a browser: copy the prompt, paste a reply, preview it, rescale it, create a plan, replace a venue, undo, explain a broken file, warn about a missing exit, and drop a file on the plans page.

## Still to do by hand

None of this tests a real AI reading a real picture. Run each picture below in at least two AI chats, such as Claude and ChatGPT:

1. Open the site, choose **Import from a picture**, then **Copy prompt**.
2. In a new chat, attach the picture, paste the prompt and send it. If the chat asks for the room's width, give the real one.
3. Paste the reply back into CrowdFlow.
4. Record the results below. Count a place as right if it is in roughly the right part of the room, within about 2 m.

| Picture | AI chat | File opened first time? | Places found / in picture | Doors and exits right? | Sizes about right? | Fixes needed before running | Notes |
|---|---|---|---|---|---|---|---|
| Clean floor plan (printed or drawn on a computer) | | | | | | | |
| Clean floor plan | | | | | | | |
| Hand sketch on paper | | | | | | | |
| Hand sketch on paper | | | | | | | |
| Photo of a real room | | | | | | | |
| Photo of a real room | | | | | | | |

Use pictures with no faces or private details. If a file can't be used, try **Copy fix request** once and record whether the second reply worked.

## What to expect

- Floor plans with labels should come back closest. Sketches depend on the handwriting. Photos are hardest, because the chat has to guess depth and hidden corners.
- Without a known width, sizes are a guess. Giving the real width matters more than anything else.
- The result is a starting point to check, never an exact copy. Move pieces in the editor after importing.
