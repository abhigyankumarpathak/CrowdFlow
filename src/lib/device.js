/**
 * What the 3D view needs from a computer, in one place. These are our
 * estimates from testing, not measured minimums: the graphics chip matters
 * more than memory, but memory is the number most people can look up.
 */
export const RECOMMENDED_MEMORY_GB = 8;

/**
 * What this browser says about the computer, or null where it says nothing.
 * Only Chrome, Edge and other Chromium browsers report memory, rounded and
 * capped at 8 GB, so a missing value is not a warning.
 */
export function deviceInfo(nav = globalThis.navigator) {
  const memory = Number(nav?.deviceMemory);
  const cores = Number(nav?.hardwareConcurrency);
  return {
    memoryGB: Number.isFinite(memory) && memory > 0 ? memory : null,
    cores: Number.isFinite(cores) && cores > 0 ? cores : null,
  };
}

/** A plain reason this computer may struggle with 3D, or null when nothing suggests it. */
export function weakDeviceReason(info = deviceInfo()) {
  if (info.memoryGB !== null && info.memoryGB < RECOMMENDED_MEMORY_GB) {
    return `This computer reports about ${info.memoryGB} GB of memory, so the 3D view may be slow here.`;
  }
  if (info.cores !== null && info.cores < 4) {
    return 'This computer has a small processor, so the 3D view may be slow here.';
  }
  return null;
}
