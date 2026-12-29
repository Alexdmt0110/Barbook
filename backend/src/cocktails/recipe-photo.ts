import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';

export function decodeRecipePhoto(value: string): Uint8Array<ArrayBuffer> {
  const jpeg = Buffer.from(value, 'base64');
  function smallFrame(): boolean {
    let offset = 2;
    while (offset + 3 < jpeg.length) {
      if (jpeg[offset++] !== 0xff) return false;
      while (offset < jpeg.length && jpeg[offset] === 0xff) offset++;
      const marker = jpeg[offset++];
      if (offset + 2 > jpeg.length || marker === 0xda || marker === 0xd9)
        return false;
      const length = jpeg.readUInt16BE(offset);
      if (length < 2 || offset + length > jpeg.length) return false;
      if (marker === 0xc0 || marker === 0xc2) {
        if (length < 8 || jpeg[offset + 2] !== 8) return false;
        const height = jpeg.readUInt16BE(offset + 3);
        const width = jpeg.readUInt16BE(offset + 5);
        return width > 0 && width <= 1024 && height > 0 && height <= 1024;
      }
      offset += length;
    }
    return false;
  }
  if (
    jpeg.length < 8 ||
    jpeg.length > 46080 ||
    jpeg[0] !== 0xff ||
    jpeg[1] !== 0xd8 ||
    jpeg[2] !== 0xff ||
    jpeg.at(-2) !== 0xff ||
    jpeg.at(-1) !== 0xd9 ||
    !smallFrame()
  )
    throw new BadRequestException(
      'La photo doit être une image JPEG de 45 Kio maximum.',
    );
  return Uint8Array.from(jpeg);
}

export async function writeRecipePhoto(
  tx: Prisma.TransactionClient,
  cocktailId: string,
  jpeg: Uint8Array<ArrayBuffer> | null,
) {
  if (jpeg) {
    await tx.cocktailPhoto.upsert({
      where: { cocktailId },
      create: { cocktailId, jpeg },
      update: { jpeg },
    });
  } else {
    await tx.cocktailPhoto.deleteMany({ where: { cocktailId } });
  }
  await tx.cocktail.update({
    where: { id: cocktailId },
    data: { imageUrl: jpeg ? `/api/cocktails/id/${cocktailId}/photo` : null },
  });
}
