import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { passImages } from "./apple-images";

function png(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 46, g: 46, b: 111, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

async function size(image: Buffer): Promise<[number, number]> {
  const { width = 0, height = 0 } = await sharp(image).metadata();
  return [width, height];
}

describe("passImages", () => {
  it("draws the icon and logo at the three screen scales", async () => {
    const images = await passImages({
      icon: await png(214, 214),
      logo: await png(1000, 250),
    });
    expect(Object.keys(images).sort()).toEqual(
      [
        "icon.png",
        "icon@2x.png",
        "icon@3x.png",
        "logo.png",
        "logo@2x.png",
        "logo@3x.png",
      ].sort(),
    );
    expect(await size(images["icon.png"])).toEqual([29, 29]);
    expect(await size(images["icon@3x.png"])).toEqual([87, 87]);
    // A wide logo keeps its shape inside the 160 × 50 point box.
    expect(await size(images["logo.png"])).toEqual([160, 40]);
    expect(await size(images["logo@2x.png"])).toEqual([320, 80]);
  });

  it("adds the holder's photo as a square thumbnail when there is one", async () => {
    const images = await passImages({
      icon: await png(64, 64),
      logo: await png(400, 100),
      thumbnail: await png(300, 400),
    });
    expect(await size(images["thumbnail.png"])).toEqual([90, 90]);
    expect(await size(images["thumbnail@2x.png"])).toEqual([180, 180]);
    expect(await size(images["thumbnail@3x.png"])).toEqual([270, 270]);
  });

  it("never enlarges a small logo past its own size", async () => {
    const images = await passImages({ icon: await png(64, 64), logo: await png(80, 20) });
    expect(await size(images["logo@3x.png"])).toEqual([80, 20]);
  });
});
