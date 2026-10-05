import { createCanvas, loadImage } from "@napi-rs/canvas";

/** Qualification uses a fixed text-only PDF, so visible ink proves the glyph
 * path ran. An image signature alone also accepts an entirely blank page. */
export async function hasVisibleInk(png: string): Promise<boolean> {
  if (!/^data:image\/(png|jpeg);base64,/.test(png)) return false;
  try {
    const image = await loadImage(Buffer.from(png.split(",")[1]!, "base64"));
    if (!image.width || !image.height || image.width * image.height > 10_000_000) return false;
    const canvas = createCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    let dark = 0;
    let light = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3]! < 200) continue;
      if (Math.min(pixels[index]!, pixels[index + 1]!, pixels[index + 2]!) < 200) dark++;
      else light++;
    }
    return dark >= 100 && light >= 100;
  } catch { return false; }
}
