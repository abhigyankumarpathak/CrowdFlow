/**
 * Scenery: trees, benches, signs and the like. It makes a venue look like
 * the real place. Anything that takes up floor space also blocks the way;
 * things overhead, such as banners and shade tents, do not. Sizes are meters
 * and only starting values: every piece can be resized.
 */
export const SCENERY = {
  tree: { label: 'Tree', w: 1, h: 1, blocks: true, about: 'The trunk and roots block the way. The branches are drawn wider.' },
  plant: { label: 'Plant', w: 0.5, h: 0.5, blocks: true, about: 'A potted plant. It blocks the way.' },
  bench: {
    label: 'Bench',
    w: 1.5,
    h: 0.5,
    blocks: true,
    about: 'It blocks the way. Nobody sits on it in the simulation: add a Seating place for that.',
  },
  bin: { label: 'Bin', w: 0.5, h: 0.5, blocks: true, about: 'A trash or recycling bin. It blocks the way.' },
  light: { label: 'Light post', w: 0.5, h: 0.5, blocks: true, about: 'It blocks the way.' },
  sign: { label: 'Sign', w: 1, h: 0.5, blocks: true, about: 'A sign on a stand. Give it a label to show on it. It blocks the way.' },
  fence: { label: 'Fence', w: 4, h: 0.5, blocks: true, about: 'A fence or barrier section. It blocks the way.' },
  banner: { label: 'Banner', w: 3, h: 0.5, blocks: false, about: 'Hangs overhead, so people walk under it. Give it a label to show on it.' },
  tent: { label: 'Shade tent', w: 3, h: 3, blocks: false, about: 'An open-sided canopy. People walk under it.' },
};

/** Whether a piece of scenery stops people walking through it. Unknown pieces block, to be safe. */
export const sceneryBlocks = (object) => SCENERY[object.item]?.blocks ?? true;
