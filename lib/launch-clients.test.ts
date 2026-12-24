import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { getLaunchClientId, getLaunchClientMap } from './launch-clients';

const saved = {
	main: process.env.SSO_CLIENT_IDS,
	extra: process.env.SSO_CLIENT_IDS_EXTRA,
};

function set(main?: string, extra?: string) {
	if (main === undefined) delete process.env.SSO_CLIENT_IDS;
	else process.env.SSO_CLIENT_IDS = main;
	if (extra === undefined) delete process.env.SSO_CLIENT_IDS_EXTRA;
	else process.env.SSO_CLIENT_IDS_EXTRA = extra;
}

afterEach(() => set(saved.main, saved.extra));

test('without the extra variable the main list is used as before', () => {
	set('https://a.example=a,https://b.example=b');
	assert.deepEqual(
		[...getLaunchClientMap()],
		[
			['https://a.example', 'a'],
			['https://b.example', 'b'],
		],
	);
});

test('extra entries are added to the main list', () => {
	set('https://a.example=a', 'https://c.example=c');
	assert.equal(getLaunchClientId('https://a.example'), 'a');
	assert.equal(getLaunchClientId('https://c.example'), 'c');
});

test('the extra entry wins for an origin in both', () => {
	set('https://a.example=old', 'https://a.example=new');
	assert.equal(getLaunchClientId('https://a.example'), 'new');
});

test('either variable alone, or neither, works', () => {
	set(undefined, 'https://c.example=c');
	assert.equal(getLaunchClientId('https://c.example'), 'c');
	set();
	assert.equal(getLaunchClientMap().size, 0);
});
