// Run: npx tsx --test lib/two-factor.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceNameFrom, problemIn } from './two-factor';

test('names a device the way a person would', () => {
	const cases: [string | null, string][] = [
		['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120.0 Safari/537.36 Edg/120.0', 'Edge on Windows'],
		['Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', 'Chrome on Android'],
		['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile Safari/604.1', 'Safari on iPhone'],
		[null, 'A browser'],
	];
	for (const [ua, name] of cases) assert.equal(deviceNameFrom(ua), name);
});

test("shows isce-auth's own words only when they are meant for people", () => {
	assert.equal(problemIn({ status: 400, body: { message: "That code isn't right." } }), "That code isn't right.");
	assert.equal(problemIn({ status: 400, body: { message: ['Enter all 6 digits.'] } }), 'Enter all 6 digits.');
	assert.equal(problemIn({ status: 429, body: { message: 'ThrottlerException' } }), 'Too many tries. Wait a minute, then try again.');
	assert.equal(problemIn({ status: 500, body: { message: 'stack trace' } }), 'Something went wrong. Try again.');
	assert.equal(problemIn({ status: 502, body: null }), 'Something went wrong. Try again.');
});
