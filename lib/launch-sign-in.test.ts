// Run: npx tsx --test lib/launch-sign-in.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchSignInUrl } from './launch-sign-in';

test('keeps the app being opened, and still asks for a sign-in', () => {
	const target = new URL(
		'https://test-connect.isce.app/auth/callback?redirect=%2Fdashboard&a=b',
	);
	const url = new URL(launchSignInUrl('https://test-auth.isce.app', target));

	assert.equal(url.origin + url.pathname, 'https://test-auth.isce.app/sign-in');
	assert.equal(url.searchParams.get('prompt'), 'login');
	assert.equal(url.searchParams.get('redirect'), target.toString());
});
