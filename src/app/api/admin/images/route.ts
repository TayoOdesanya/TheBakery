import { randomUUID } from 'node:crypto';
import { api, dbCheck, json } from '@/lib/server/http';
import { requireStaff, HttpError } from '@/lib/server/auth';
import { localMode } from '@/lib/local/config';
import { saveLocalImage } from '@/lib/local/storage';
export const POST = api(async (request) => {
  const actor = await requireStaff(true);
  if (Number(request.headers.get('content-length') || 0) > 6 * 1024 * 1024)
    throw new HttpError(413, 'Image too large.');
  const form = await request.formData();
  const file = form.get('image');
  if (!(file instanceof File) || file.size > 5 * 1024 * 1024)
    throw new HttpError(400, 'Choose a JPEG, PNG or WebP image smaller than 5 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
  const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp =
    Buffer.from(bytes.slice(0, 4)).toString() === 'RIFF' &&
    Buffer.from(bytes.slice(8, 12)).toString() === 'WEBP';
  const ext = png ? 'png' : jpg ? 'jpg' : webp ? 'webp' : null;
  if (!ext) throw new HttpError(400, 'Unsupported image format.');
  const name = `${randomUUID()}.${ext}`;
  if (localMode()) {
    await saveLocalImage(name, bytes);
    return json({ path: `products/${name}` }, 201);
  }
  const { error } = await actor.db.storage.from('products').upload(name, bytes, {
    contentType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}`,
    upsert: false,
  });
  dbCheck(error);
  return json({ path: `products/${name}` }, 201);
}, true);
