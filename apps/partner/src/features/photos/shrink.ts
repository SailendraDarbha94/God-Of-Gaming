import { uploadSize } from './photos';

const JPEG_QUALITY = 0.8;

/**
 * A photo as it is uploaded: small enough for a phone's connection, upright, and a JPEG whatever it was.
 * Drawing it anew leaves behind what the camera wrote into the file, the place it was taken included.
 * Rejects for a file the browser cannot show, as HEIC is outside Safari.
 */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const photo = new Image();
    photo.src = url;
    await photo.decode();
    const { width, height } = uploadSize({
      width: photo.naturalWidth,
      height: photo.naturalHeight,
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (context === null) {
      throw new Error('No canvas to draw the photo on');
    }
    // A JPEG has no transparency; without this, what is see-through would turn black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(photo, 0, 0, width, height);
    return await toJpeg(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob === null) {
          reject(new Error('The photo could not be written as a JPEG'));
        } else {
          resolve(blob);
        }
      },
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}
