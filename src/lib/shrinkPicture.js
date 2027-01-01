import { PICTURE_LIMITS } from './pictureRead';

/**
 * A smaller copy of a picture to send for reading: at most `longSide` pixels
 * on its long side, as a JPEG. Drawing it again leaves out everything stored
 * with the photo, such as where it was taken. Throws an Error with a plain
 * message when the browser can't open the picture.
 */
export async function shrinkPicture(file, longSide = PICTURE_LIMITS.longSide) {
  if (!file?.type?.startsWith('image/')) throw new Error('That isn’t a picture. Choose a JPG, PNG or WebP.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This browser can’t open that picture. Save it as a JPG or PNG and try again.');
  }
  const scale = Math.min(1, longSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff'; // see-through parts of a PNG read as white, not black
  g.fillRect(0, 0, width, height);
  g.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error('This browser couldn’t prepare the picture. Try a different one.');
  const image = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('The picture couldn’t be read. Try again.'));
    reader.readAsDataURL(blob);
  });
  if (image.length > PICTURE_LIMITS.maxChars) throw new Error('That picture is too large even after shrinking. Try a different one.');
  return { image, mediaType: 'image/jpeg', width, height, url: URL.createObjectURL(blob) };
}
