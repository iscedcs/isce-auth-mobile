// Run: npx tsx --test lib/image-type.test.ts
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { S3Client } from '@aws-sdk/client-s3';
import { MAX_IMAGE_BYTES, detectImageType, newImageName } from './image-type';
import { POST } from '../app/api/upload/route';

process.env.S3_ENDPOINT = 'https://fra1.digitaloceanspaces.com';
process.env.ACCESS_KEY_ID = 'test';
process.env.SECRET_KEY = 'test';

const send = mock.method(S3Client.prototype, 'send', async () => ({}));
const latin = (s: string) => Buffer.from(s, 'latin1');
const pictures: [string, Buffer][] = [
	['image/jpeg', latin('\xff\xd8\xff\xe0 rest of it')],
	['image/png', latin('\x89PNG\r\n\x1a\n rest of it')],
	['image/gif', latin('GIF89a rest of it')],
	['image/webp', latin('RIFF\x01\x02\x03\x04WEBPVP8 ')],
];
const notPictures: [string, Buffer][] = [
	['html', latin('<!doctype html><script>alert(1)</script>')],
	['svg', latin('<svg xmlns="http://www.w3.org/2000/svg" onload="x()"/>')],
	['pdf', latin('%PDF-1.4 rest of it')],
	['mp4', latin('\x00\x00\x00\x18ftypmp42 rest')],
	['wav, which also starts with RIFF', latin('RIFF\x01\x02\x03\x04WAVEfmt ')],
	['program', latin('MZ\x90\x00 rest of it')],
	['empty', Buffer.alloc(0)],
];

function upload(bytes: Buffer, name = 'Ada Obi passport.jpg', type = 'image/jpeg') {
	const form = new FormData();
	form.append('file', new Blob([new Uint8Array(bytes)], { type }), name);
	return POST(new Request('http://localhost/api/upload', { method: 'POST', body: form }));
}

test('knows a picture by its bytes and nothing else', () => {
	for (const [mime, bytes] of pictures) assert.equal(detectImageType(bytes)?.mime, mime);
	for (const [what, bytes] of notPictures) assert.equal(detectImageType(bytes), null, what);
	assert.notEqual(newImageName('png'), newImageName('png'));
});

test('stores a picture under our own name and its real type', async () => {
	for (const [mime, bytes] of pictures) {
		send.mock.resetCalls();
		const res = await upload(bytes, 'Ada Obi passport.html', 'text/html');
		const body = await res.json();
		assert.equal(res.status, 200);
		assert.equal(body.success, true);
		assert.match(body.url, /^https:\/\/isce-image\.fra1\.digitaloceanspaces\.com\/\d{13}-[0-9a-f]{24}\.(jpg|png|gif|webp)$/);
		const { input } = send.mock.calls[0].arguments[0] as unknown as { input: Record<string, unknown> };
		assert.equal(input.ContentType, mime);
		assert.equal(input.ACL, 'public-read');
		assert.ok(body.url.endsWith(`/${input.Key}`));
		assert.deepEqual(input.Body, bytes);
	}
});

test('refuses anything else, even called a picture, and stores nothing', async () => {
	send.mock.resetCalls();
	for (const [what, bytes] of notPictures) assert.equal((await upload(bytes)).status, 415, what);
	assert.equal(send.mock.callCount(), 0);
});

test('takes exactly 4 MB and refuses one byte more', async () => {
	const full = Buffer.concat([pictures[0][1], Buffer.alloc(MAX_IMAGE_BYTES)]).subarray(0, MAX_IMAGE_BYTES);
	send.mock.resetCalls();
	assert.equal((await upload(full)).status, 200);
	assert.equal((await upload(Buffer.concat([full, Buffer.alloc(1)]))).status, 413);
	assert.equal(send.mock.callCount(), 1);
});

test('refuses a huge declared size before reading it, and a request with no file', async () => {
	const post = (init: RequestInit) => POST(new Request('http://localhost/api/upload', { method: 'POST', ...init }));
	assert.equal((await post({ body: 'x', headers: { 'content-length': '99999999' } })).status, 413);
	assert.equal((await post({ body: 'x' })).status, 400);
	assert.equal((await post({ body: new FormData() })).status, 400);
});
