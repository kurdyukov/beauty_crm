// Runs in the browser: shrinks a phone photo before it is uploaded. Drawing on a
// canvas also drops the EXIF data (GPS position, phone model).

export type Compressed = { blob: Blob; width: number; height: number };

const TARGET_BYTES = 280_000;

async function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const toBlob = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  // WebP is smaller; Safari can't encode it and silently returns PNG, so fall back to JPEG.
  const webp = await toBlob("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await toBlob("image/jpeg");
  if (!jpeg) throw new Error("encode");
  return jpeg;
}

function draw(bitmap: ImageBitmap, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** The photo at up to 1600 px, about 250 KB, and a 480 px thumbnail. */
export async function compressPhoto(file: File): Promise<{ photo: Compressed; thumb: Compressed }> {
  // "from-image" applies the phone's rotation so portraits stay upright.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const big = draw(bitmap, 1600);
    let quality = 0.82;
    let blob = await encode(big, quality);
    while (blob.size > TARGET_BYTES && quality > 0.5) {
      quality -= 0.08;
      blob = await encode(big, quality);
    }
    const small = draw(bitmap, 480);
    const thumb = await encode(small, 0.75);
    return {
      photo: { blob, width: big.width, height: big.height },
      thumb: { blob: thumb, width: small.width, height: small.height },
    };
  } finally {
    bitmap.close();
  }
}
