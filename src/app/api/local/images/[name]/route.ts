import { assertLocalRequest } from '@/lib/local/config';
import { readLocalImage } from '@/lib/local/storage';
export async function GET(request: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    assertLocalRequest(request);
  } catch {
    return new Response('Not found', { status: 404 });
  }
  const { name } = await params;
  const bytes = await readLocalImage(name);
  if (!bytes) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': name.endsWith('.jpg')
        ? 'image/jpeg'
        : name.endsWith('.png')
          ? 'image/png'
          : 'image/webp',
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
