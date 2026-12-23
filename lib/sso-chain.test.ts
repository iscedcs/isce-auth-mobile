// Run: NEXT_PUBLIC_URL=https://test-auth.isce.app npx tsx --test lib/sso-chain.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS } from './products';
import {
	CLEARING_PRODUCT_IDS,
	MAX_HOPS,
	buildHops,
	decodeChain,
	encodeChain,
	hopUrl,
	signedOutUrl,
} from './sso-chain';

const first = PRODUCTS.find((p) => CLEARING_PRODUCT_IDS.includes(p.id))!;
const notClearing = PRODUCTS.find((p) => !CLEARING_PRODUCT_IDS.includes(p.id))!;

test('one clear URL per product that ships one, in product order', () => {
	const hops = buildHops();
	const expected = PRODUCTS.filter((p) => CLEARING_PRODUCT_IDS.includes(p.id));
	assert.equal(hops.length, expected.length);
	assert.ok(hops.length >= 2);
	assert.equal(new URL(hops[0]).origin, new URL(expected[0].url).origin);
	assert.equal(new URL(hops[0]).pathname, '/auth/sso-clear');
});

test('products without a clear page are never visited', () => {
	const origins = buildHops().map((h) => new URL(h).origin);
	for (const p of PRODUCTS.filter((x) => !CLEARING_PRODUCT_IDS.includes(x.id))) {
		assert.ok(!origins.includes(new URL(p.url).origin), p.name);
	}
});

test('the app you signed out from is skipped', () => {
	const all = buildHops();
	const skipOrigin = new URL(all[0]).origin;
	const hops = buildHops(skipOrigin);
	assert.equal(hops.length, all.length - 1);
	assert.ok(hops.every((h) => new URL(h).origin !== skipOrigin));
});

test('never more than MAX_HOPS', () => {
	assert.ok(buildHops().length <= MAX_HOPS);
});

test('the cookie round-trips', () => {
	const hops = buildHops();
	const back = decodeChain(encodeChain({ hops, apps: [first.name], redirect: 'https://x.test/' }));
	assert.deepEqual(back?.hops, hops);
	assert.deepEqual(back?.apps, [first.name]);
});

test('a forged cookie cannot point anywhere else', () => {
	const forged = encodeChain({
		hops: ['https://evil.example/auth/sso-clear', new URL('/auth/sso-clear', notClearing.url).toString(), new URL('/auth/sso-clear', first.url).toString()],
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

test('isce-auth client names map to product names for display', async () => {
	const { knownProductNames } = await import('./sso-sessions');
	assert.deepEqual(knownProductNames(['Store Web (LYDYA)', 'Events Web (Gada)', 'LYNCON', 'Nonsense', 5]), ['LYDYA', 'Gada', 'LYNCON'].filter((n) => PRODUCTS.some((p) => p.name === n)));
	assert.deepEqual(knownProductNames('x'), []);
});
