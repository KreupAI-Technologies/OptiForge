import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

/**
 * Global check on links a client stores (fileUrl, documentUrl, website,
 * linkedIn, ...). A link that screens later open must not be able to run
 * code: `javascript:`/`vbscript:` links, and `data:` links other than raster
 * images, are refused in every request body, whatever the handler does with
 * it. Fields are recognised by name (ending in url, uri, href, link, website
 * or linkedin, singular or plural, any case) at any depth.
 *
 * Only the schemes a browser can run or render as a page are refused
 * (javascript, vbscript, file, and data other than
 * data:image/(png|jpeg|gif|webp), used for logos and signatures drawn in the
 * app), so free text such as "Ref: 12" in a link field still saves.
 */
export const LINK_FIELD = /(url|uri|href|link|website|linkedin)s?$/i;
const BLOCKED_SCHEMES = new Set(['javascript', 'vbscript', 'file', 'data']);
const RASTER_DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp)[;,]/i;
const MAX_DEPTH = 10;

/** Why a link is refused, or null when it is fine. */
export function unsafeLinkReason(value: string): string | null {
  // Browsers drop control characters and spaces inside a scheme
  // ("java\tscript:"), so judge the link with them removed.
  const squashed = value.replace(/[\u0000-\u0020\u007f]/g, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(squashed);
  if (!scheme) return null;
  const name = scheme[1].toLowerCase();
  if (!BLOCKED_SCHEMES.has(name)) return null;
  if (name === 'data' && RASTER_DATA_IMAGE.test(squashed)) return null;
  return `${name}: links are not allowed`;
}

export function assertSafeLinks(body: unknown): void {
  const walk = (v: unknown, path: string, linkField: boolean, depth: number): void => {
    if (depth > MAX_DEPTH || v === null || v === undefined) return;
    if (typeof v === 'string') {
      if (linkField) {
        const reason = unsafeLinkReason(v);
        if (reason) throw new BadRequestException(`${path}: ${reason}`);
      }
      return;
    }
    if (typeof v !== 'object' || v instanceof Date || Buffer.isBuffer(v)) return;
    if (Array.isArray(v)) {
      v.forEach((item, i) => walk(item, `${path}[${i}]`, linkField, depth + 1));
      return;
    }
    for (const [k, child] of Object.entries(v as Record<string, unknown>)) {
      walk(child, path ? `${path}.${k}` : k, LINK_FIELD.test(k), depth + 1);
    }
  };
  walk(body, '', false, 0);
}

@Injectable()
export class LinkFieldsPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    if (metadata.type !== 'body') return value;
    if (metadata.data && LINK_FIELD.test(metadata.data) && typeof value === 'string') {
      const reason = unsafeLinkReason(value);
      if (reason) throw new BadRequestException(`${metadata.data}: ${reason}`);
      return value;
    }
    assertSafeLinks(value);
    return value;
  }
}
