import { randomBytes } from 'node:crypto';

/** Largest picture /api/upload stores. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export interface ImageType {
	mime: string;
	ext: string;
}

/**
 * What a picture really is, from its first bytes. The name and type the caller
 * claims are never trusted. Anything not listed is refused, SVG and HTML
 * included, because they can carry scripts.
 */
export function detectImageType(bytes: Uint8Array): ImageType | null {
	const start = Buffer.from(bytes.subarray(0, 12)).toString('latin1');
	if (start.startsWith('\xff\xd8\xff')) return { mime: 'image/jpeg', ext: 'jpg' };
	if (start.startsWith('\x89PNG\r\n\x1a\n')) return { mime: 'image/png', ext: 'png' };
	if (start.startsWith('GIF87a') || start.startsWith('GIF89a')) return { mime: 'image/gif', ext: 'gif' };
	if (start.startsWith('RIFF') && start.slice(8) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
	return null;
}

/** A name of ours: the sender's file name can hold personal details, and links are public. */
export function newImageName(ext: string): string {
	return `${Date.now()}-${randomBytes(12).toString('hex')}.${ext}`;
}
