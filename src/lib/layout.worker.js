import { searchLayout } from '../sim/layout';

// Runs the layout search away from the page, so scrolling, playback and typing never freeze.
// Cancelling ends this worker, so the search itself needs no way to stop.
self.onmessage = ({ data: { settings, venue } }) => {
  let last = 0;
  try {
    const result = searchLayout(settings, venue, {
      onProgress: (share) => {
        // About a hundred updates are plenty for the progress bar.
        if (share === 1 || share - last >= 0.01) {
          last = share;
          self.postMessage({ type: 'progress', share });
        }
      },
    });
    self.postMessage({ type: 'done', result });
  } catch (error) {
    self.postMessage({ type: 'error', message: error.message });
  }
};
