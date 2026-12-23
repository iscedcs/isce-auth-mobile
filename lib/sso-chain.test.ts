// Run: NEXT_PUBLIC_URL=https://test-auth.isce.app npx tsx --test lib/sso-chain.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS } from './products';
import {
	MAX_HOPS,
	buildHops,
	decodeChain,
	encodeChain,
	hopUrl,
	signedOutUrl,
} from './sso-chain';

const names = PRODUCTS.map((p) => p.name);
const first = PRODUCTS[0];
const second = PRODUCTS[1];

test('one clear URL per signed-in app, in product order', () => {
	const hops = buildHops([second.name, first.name]);
	assert.equal(hops.length, 2);
	assert.equal(new URL(hops[0]).origin, new URL(first.url).origin);
	assert.equal(new URL(hops[0]).pathname, '/auth/sso-clear');
});

test('the app you signed out from is skipped', () => {
	const hops = buildHops(names, new URL(first.url).origin);
	assert.ok(hops.every((h) => new URL(h).origin !== new URL(first.url).origin));
	assert.equal(hops.length, new Set(PRODUCTS.map((p) => new URL(p.url).origin)).size - 1);
});

test('unknown app names are dropped', () => {
	assert.deepEqual(buildHops(['Not an app', '<script>']), []);
});

test('never more than MAX_HOPS', () => {
	assert.ok(buildHops(names).length <= MAX_HOPS);
});

test('the cookie round-trips', () => {
	const hops = buildHops(names);
	const back = decodeChain(encodeChain({ hops, apps: [first.name], redirect: 'https://x.test/' }));
	assert.deepEqual(back?.hops, hops);
	assert.deepEqual(back?.apps, [first.name]);
});

test('a forged cookie cannot point anywhere else', () => {
	const forged = encodeChain({
		hops: ['https://evil.example/auth/sso-clear', new URL('/auth/sso-clear', first.url).toString()],
		apps: ['<script>', first.name],
		redirect: null,
	});
	const back = decodeChain(forged);
	assert.deepEqual(back?.hops, [new URL('/auth/sso-clear', first.url).toString()]);
	assert.deepEqual(back?.apps, [first.name]);
});

test('garbage and empty cookies give nothing', () => {
	assert.equal(decodeChain(undefined), null);
	assert.equal(decodeChain('%%%not-base64'), null);
	assert.equal(decodeChain(Buffer.from('"x"').toString('base64url')), null);
});

test('the hop carries the way back to the chain', () => {
	const u = new URL(hopUrl(new URL('/auth/sso-clear', first.url).toString(), 'https://auth.isce.app'));
	assert.equal(u.searchParams.get('next'), 'https://auth.isce.app/sso/chain');
});

test('signed-out URL carries redirect and apps', () => {
	const u = new URL(signedOutUrl('https://auth.isce.app', { apps: ['A', 'B'], redirect: 'https://r.test/' }));
	assert.equal(u.pathname, '/signed-out');
	assert.equal(u.searchParams.get('apps'), 'A,B');
	assert.equal(u.searchParams.get('redirect'), 'https://r.test/');
});
