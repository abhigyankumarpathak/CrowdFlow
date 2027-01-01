# Import from a picture: test log

There are two ways to read a picture. **Read with AI** sends a smaller copy to Claude Sonnet 5.6 (Opus 5.6 for **Read it again more carefully**) through CrowdFlow's server. **Use your own AI chat** has the organizer's chat write a `crowdflow-venue.json` file. Both end in the same venue file and the same checks, so the import is only as good as the reading. This page records how well that works on real pictures.

`src/lib/pictureRead.test.js` covers Read with AI with saved replies, so tests never call the API or cost anything:
- a reply becomes a venue file that passes the usual checks and makes a plan
- a picture that isn't a venue gives a plain reason, and a broken piece is caught
- the reply schema uses only what structured outputs support
- costs follow the model that answered, every early stop has plain words, and days are counted in UTC

For Read with AI, add rows with "Sonnet 5.6" or "Opus 5.6 (careful)" as the AI chat, so the two models can be compared on the same pictures.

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
