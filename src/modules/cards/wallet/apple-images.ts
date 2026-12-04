import sharp from "sharp";

/**
 * The pictures of a generic Apple Wallet pass, drawn at the three screen
 * scales Wallet picks from. Sizes are Apple's, in points.
 */

const SCALES = [1, 2, 3] as const;
const ICON_POINTS = 29;
const LOGO_BOX = { width: 160, height: 50 } as const;
const THUMBNAIL_POINTS = 90;

export interface PassImageSources {
  /** A square picture; drawn small next to notifications. */
  icon: Buffer;
  /** The brand mark, top left of the pass. */
  logo: Buffer;
  /** The holder's photo, if they have one. */
  thumbnail?: Buffer | null;
}

export type PassImages = Readonly<Record<string, Buffer>>;

type Scale = (typeof SCALES)[number];

const fileName = (base: string, scale: Scale): string =>
  scale === 1 ? `${base}.png` : `${base}@${scale}x.png`;

async function atEveryScale(
  base: string,
  draw: (scale: Scale) => Promise<Buffer>,
): Promise<[string, Buffer][]> {
  return Promise.all(
    SCALES.map(async (scale): Promise<[string, Buffer]> => [
      fileName(base, scale),
      await draw(scale),
    ]),
  );
}

const square = (source: Buffer, points: number) => (scale: Scale) =>
  sharp(source)
    .resize(points * scale, points * scale, { fit: "cover" })
    .png()
    .toBuffer();

const logo = (source: Buffer) => (scale: Scale) =>
  sharp(source)
    .resize(LOGO_BOX.width * scale, LOGO_BOX.height * scale, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();

export async function passImages(sources: PassImageSources): Promise<PassImages> {
  const groups = await Promise.all([
    atEveryScale("icon", square(sources.icon, ICON_POINTS)),
    atEveryScale("logo", logo(sources.logo)),
    sources.thumbnail
      ? atEveryScale("thumbnail", square(sources.thumbnail, THUMBNAIL_POINTS))
      : Promise.resolve([]),
  ]);
  return Object.fromEntries(groups.flat());
}
