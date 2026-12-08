import { logoImage } from '@/lib/og';

/** The brand mark as a PNG, for Organization structured data (search engines want a raster logo). */
export function GET() {
  return logoImage(512);
}
