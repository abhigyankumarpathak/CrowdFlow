import { EXAMPLE_FILE, FILE_KINDS, FILE_PIECES, VENUE_FILE } from './venueFile';

const [minSize, maxSize] = VENUE_FILE.size;

/** How positions and sizes work, shared by both ways of reading a picture. */
export const MEASURING = `- Every position and size is in meters.
- The venue is a rectangle. x is meters from its left edge, y is meters from its top edge, as seen in the picture from above.
- Each object is a rectangle: x and y are its top-left corner, w is its width (across) and h is its length (down).`;

/** The kinds of object and place, from the file format. */
export const OBJECT_TYPES = `${Object.entries(FILE_PIECES)
  .map(([key, piece]) => `- "${key}": ${piece.about}.`)
  .join('\n')}
- "place": somewhere people go to be served or to spend time. Also give "kind" and "name". The kinds are:
${Object.entries(FILE_KINDS)
  .map(([key, item]) => `  - "${key}": ${item.label.toLowerCase()}`)
  .join('\n')}
  Use the name written in the picture if there is one, such as "Check-in" or "Hot food". Places people visit belong here, not under "table".`;

/** Limits every file must keep to. */
export const FILE_LIMITS = `- The venue's width and height: ${minSize} to ${maxSize} meters.
- Up to ${VENUE_FILE.maxObjects} objects, of which up to ${VENUE_FILE.maxPlaces} are places. Merge a long row of similar booths into fewer places if needed.
- Every object at least ${VENUE_FILE.minSide} m wide and long, and fully inside the venue.
- Names up to ${VENUE_FILE.maxName} characters.
- Include at least one entrance and one exit. Put them on the edge of the venue.`;

/**
 * The prompt people paste into their own AI chat with a picture of their
 * venue. Built from the file format, so the two never disagree.
 */
export const IMPORT_PROMPT = `You are helping me turn a picture of my event venue into a CrowdFlow venue file. CrowdFlow is a website that simulates crowds at events. I have attached a photo, screenshot, sketch or floor plan of the venue.

Return ONLY a JSON file in the format below, named crowdflow-venue.json. If you can create files, give it as a file to download. Otherwise, reply with the JSON alone in one code block. Do not add anything else.

HOW MEASUREMENTS WORK
${MEASURING}
- If the picture shows no scale (no dimensions, no grid, nothing of known size), STOP and ask me for one real measurement, such as the width of the room, before you answer. Common sizes you may use only as a last resort: a standard door is about 0.9 m wide, a folding table about 1.8 m by 0.75 m.

THE FILE
{
  "format": "${VENUE_FILE.format}",
  "version": ${VENUE_FILE.version},
  "name": short name for the venue,
  "venue": { "width": meters, "height": meters, "outdoor": true or false },
  "objects": [ one entry per object, see below ],
  "notes": [ "anything you guessed, could not see or are unsure of, one item per note" ]
}

OBJECT TYPES (the "type" field)
${OBJECT_TYPES}

LIMITS
${FILE_LIMITS}

RULES
- Do not invent staff numbers, service times or attendance. Leave them out. I will set them in CrowdFlow.
- Only if I told you, you may add "event": { "attendance": number of people, "durationMinutes": length of the event }.
- List in "notes" everything you guessed: sizes estimated from the picture, areas hidden or cut off, objects you weren't sure about.
- Keep walkways open as they are in the picture. Don't add objects that aren't there.

COMPLETE EXAMPLE
${EXAMPLE_FILE}`;
