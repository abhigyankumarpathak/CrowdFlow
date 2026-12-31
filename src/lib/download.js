/** Save text as a file in the browser's downloads. */
export function downloadText(name, text, type) {
  // A byte-order mark lets Excel read accented letters in a CSV correctly.
  const blob = new Blob([type.startsWith('text/csv') ? '\uFEFF' : '', text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
