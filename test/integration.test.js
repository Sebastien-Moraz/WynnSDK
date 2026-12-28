/**
 * End-to-end tests: only `fetch` is faked, everything between the controllers and the network is real.
 */
import { inspect } from 'node:util';
import { afterEach, describe, expect, jest, test } from '@jest/globals';
import WynnSDK, { WynnApiError } from '../src/index.js';

const BASE = 'https://api.wynncraft.com/v3';

const json = (body, { status = 200, statusText, headers = {} } = {}) =>
	new Response(JSON.stringify(body), {
		status,
		statusText,
		headers: { 'content-type': 'application/json', ...headers },
	});

const cacheable = (body) => json(body, { headers: { 'cache-control': 'public, max-age=60' } });

/** A fetch answering by URL: `routes` maps API paths to response factories. */
const routedFetch = (routes) => jest.fn(async (url) => {
	const route = routes[url.slice(BASE.length)];
	if (!route) throw new Error(`Unexpected request: ${url}`);
	return route();
});

const urlsOf = (fetch) => fetch.mock.calls.map(([url]) => url);

const rejectionOf = (promise) => promise.then(
	() => { throw new Error('Expected the promise to reject'); },
	(error) => error,
);

afterEach(() => {
	jest.useRealTimers();
});

describe('POST /player/whoami', () => {
	test('is authenticated and never cached', async () => {
		let calls = 0;
		const fetch = jest.fn(async () => cacheable({ call: ++calls }));
		const sdk = new WynnSDK({ token: 'secret-token', fetch });

		await expect(sdk.player.getWhoami()).resolves.toEqual({ call: 1 });
		await expect(sdk.player.getWhoami()).resolves.toEqual({ call: 2 });

		expect(fetch).toHaveBeenCalledTimes(2);
		for (const [url, init] of fetch.mock.calls) {
			expect(url).toBe(`${BASE}/player/whoami`);
			expect(init.method).toBe('POST');
			expect(init.headers).toMatchObject({
				'Accept': 'application/json',
				'Authorization': 'Bearer secret-token',
			});
			expect(init.headers['User-Agent']).toMatch(/^WynnSDK\//);
			expect(init.body).toBeUndefined();
		}
		expect(sdk.api.cache.size).toBe(0);
	});
});

describe('parameter validation', () => {
	test.each(['.', '..', '', '   '])('getPlayer(%j) rejects with a TypeError before any request', async (value) => {
		const fetch = jest.fn();
		const sdk = new WynnSDK({ fetch });

		await expect(sdk.player.getPlayer(value)).rejects.toThrow(TypeError);
		expect(fetch).not.toHaveBeenCalled();
	});

	test('path and query injection is encoded', async () => {
		const fetch = jest.fn(async () => json({}));
		const sdk = new WynnSDK({ fetch });

		await sdk.player.getPlayer('../guild?x#y');

		expect(urlsOf(fetch)).toEqual([`${BASE}/player/..%2Fguild%3Fx%23y`]);
	});
});

describe('getHuntersInSameServer', () => {
	const fullStats = (username, gamemode) => ({
		username,
		activeCharacter: 'char-1',
		characters: { 'char-1': { type: 'ARCHER', gamemode } },
	});

	/** Three players online on the same server as Alice; `overrides` replaces some routes. */
	const hunterRoutes = (overrides = {}) => ({
		'/map/locations/player': () => json([{ name: 'Alice', uuid: 'u-alice', server: 'WC1' }]),
		'/player?identifier=uuid&server=WC1': () => json({ players: { 'u-alice': 'WC1', 'u-hunter': 'WC1', 'u-gone': 'WC1' } }),
		'/player/u-alice?fullResult': () => json(fullStats('Alice', [])),
		'/player/u-hunter?fullResult': () => json(fullStats('Bob', ['hunted'])),
		'/player/u-gone?fullResult': () => json({ Error: 'Not Found' }, { status: 404 }),
		...overrides,
	});

	test.each(['Alice', 'alice', 'ALICE', 'u-alice'])(
		'finds the server of %s, reads the embedded character and ignores a 404 player',
		async (identifier) => {
			const fetch = routedFetch(hunterRoutes());
			const sdk = new WynnSDK({ fetch });

			const hunters = await sdk.player.getHuntersInSameServer(identifier);

			expect(hunters).toEqual([{
				...fullStats('Bob', ['hunted']),
				character: { type: 'ARCHER', gamemode: ['hunted'] },
			}]);
			// No /characters/ request: the character comes from the full stats.
			expect(urlsOf(fetch).sort()).toEqual(Object.keys(hunterRoutes()).map(path => BASE + path).sort());
		},
	);

	test('propagates a 401 raised for one player', async () => {
		const url = `${BASE}/player/u-hunter?fullResult`;
		const fetch = routedFetch(hunterRoutes({
			'/player/u-hunter?fullResult': () => json({ Error: 'Unauthorized' }, { status: 401 }),
		}));
		const sdk = new WynnSDK({ fetch });

		const error = await rejectionOf(sdk.player.getHuntersInSameServer('Alice'));

		expect(error).toBeInstanceOf(WynnApiError);
		expect(error).toMatchObject({ status: 401, url, body: { Error: 'Unauthorized' } });
	});
});

describe('rate limit buckets', () => {
	test('items and search share SHARED, online players use PLAYER', async () => {
		const fetch = jest.fn(async () => json({}));
		const sdk = new WynnSDK({ fetch });
		const used = () => Object.fromEntries(
			Object.entries(sdk.api.rateLimiter.timestamps)
				.filter(([, times]) => times.length > 0)
				.map(([bucket, times]) => [bucket, times.length]),
		);

		await sdk.item.getItemFullList();
		await sdk.search('bow');
		expect(used()).toEqual({ SHARED: 2 });

		await sdk.player.getPlayersOnline();
		expect(used()).toEqual({ SHARED: 2, PLAYER: 1 });
		expect(urlsOf(fetch)).toEqual([
			`${BASE}/item/database?fullResult`,
			`${BASE}/search/bow`,
			`${BASE}/player?identifier=username`,
		]);
	});

	test('an exhausted SHARED bucket holds back search but not PLAYER requests', async () => {
		jest.useFakeTimers();
		const exhausted = {
			'ratelimit-bucket': 'shared',
			'ratelimit-limit': '50',
			'ratelimit-remaining': '0',
			'ratelimit-reset': '30',
		};
		const fetch = routedFetch({
			'/item/database?fullResult': () => json([], { headers: exhausted }),
			'/search/bow': () => json({ query: 'bow' }),
			'/player?identifier=username': () => json({ total: 0 }),
		});
		const sdk = new WynnSDK({ fetch });

		await sdk.item.getItemFullList();
		const search = sdk.search('bow');
		await sdk.player.getPlayersOnline();
		await jest.advanceTimersByTimeAsync(29000);
		expect(urlsOf(fetch)).not.toContain(`${BASE}/search/bow`);

		await jest.advanceTimersByTimeAsync(2000);
		await expect(search).resolves.toEqual({ query: 'bow' });
	});
});

describe('response cache', () => {
	const itemFetch = () => jest.fn(async () => cacheable({ results: [{ name: 'Bow' }] }));

	test('callers are isolated from the cache by default', async () => {
		const fetch = itemFetch();
		const sdk = new WynnSDK({ fetch });

		const first = await sdk.item.getItemFullList();
		first.results[0].name = 'mutated';
		const second = await sdk.item.getItemFullList();
		second.results.length = 0;
		const third = await sdk.item.getItemFullList();

		expect(third).toEqual({ results: [{ name: 'Bow' }] });
		expect(third).not.toBe(second);
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	test('clone: false returns the cached object itself', async () => {
		const fetch = itemFetch();
		const sdk = new WynnSDK({ fetch, clone: false });

		const first = await sdk.item.getItemFullList();
		first.results[0].name = 'mutated';
		const second = await sdk.item.getItemFullList();

		expect(second).toBe(first);
		expect(second.results[0].name).toBe('mutated');
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	test('concurrent callers share one request and get independent copies', async () => {
		const fetch = itemFetch();
		const sdk = new WynnSDK({ fetch });

		const [a, b] = await Promise.all([sdk.item.getItemFullList(), sdk.item.getItemFullList()]);

		expect(a).toEqual(b);
		expect(a).not.toBe(b);
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	test('clearCache() invalidates cached responses', async () => {
		const fetch = itemFetch();
		const sdk = new WynnSDK({ fetch });

		await sdk.item.getItemFullList();
		sdk.clearCache();
		await sdk.item.getItemFullList();

		expect(fetch).toHaveBeenCalledTimes(2);
	});
});

describe('HTTP 429 and errors', () => {
	const limited = (retryAfter) => json(
		{ Error: 'Too Many Requests' },
		{ status: 429, headers: { 'retry-after': retryAfter } },
	);

	test('retries after the Retry-After delay', async () => {
		jest.useFakeTimers();
		const fetch = jest.fn()
			.mockResolvedValueOnce(limited('2'))
			.mockResolvedValueOnce(json({ ok: true }));
		const sdk = new WynnSDK({ fetch });

		const result = sdk.search('bow');
		await jest.advanceTimersByTimeAsync(1999);
		expect(fetch).toHaveBeenCalledTimes(1);

		// Retry-After plus the safety margin and the jitter.
		await jest.advanceTimersByTimeAsync(1500);
		await expect(result).resolves.toEqual({ ok: true });
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	test('fails at once when Retry-After exceeds maxRetryDelay', async () => {
		const fetch = jest.fn(async () => limited('10'));
		const sdk = new WynnSDK({ fetch, maxRetryDelay: 5000 });

		const error = await rejectionOf(sdk.search('bow'));

		expect(error).toBeInstanceOf(WynnApiError);
		expect(error.message).toContain('maxRetryDelay');
		expect(error).toMatchObject({
			status: 429,
			url: `${BASE}/search/bow`,
			body: { Error: 'Too Many Requests' },
		});
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	test('fails once maxRetries is exhausted', async () => {
		const fetch = jest.fn(async () => limited('1'));
		const sdk = new WynnSDK({ fetch, maxRetries: 0 });

		await expect(sdk.search('bow')).rejects.toMatchObject({ name: 'WynnApiError', status: 429 });
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	test('an API error reaches the caller with status, url and body, and is not cached', async () => {
		const fetch = jest.fn(async () => json(
			{ Error: 'Not Found', detail: 'No such player' },
			{ status: 404, statusText: 'Not Found', headers: { 'cache-control': 'max-age=60' } },
		));
		const sdk = new WynnSDK({ fetch });

		const error = await rejectionOf(sdk.player.getPlayer('nobody'));

		expect(error).toBeInstanceOf(WynnApiError);
		expect(error.message).toBe('404 Not Found: Not Found: No such player');
		expect(error).toMatchObject({
			status: 404,
			url: `${BASE}/player/nobody`,
			body: { Error: 'Not Found', detail: 'No such player' },
		});
		await expect(sdk.player.getPlayer('nobody')).rejects.toThrow(WynnApiError);
		expect(fetch).toHaveBeenCalledTimes(2);
	});
});

describe('token confidentiality', () => {
	test('the token does not appear when the SDK or an error is serialised', async () => {
		const token = 'very-secret-token';
		const fetch = jest.fn(async () => json({ Error: 'Forbidden' }, { status: 403 }));
		const sdk = new WynnSDK({ token, fetch });

		const error = await rejectionOf(sdk.player.getWhoami());

		// The token was really used.
		expect(fetch.mock.calls[0][1].headers.Authorization).toBe(`Bearer ${token}`);
		for (const value of [sdk, error]) {
			expect(JSON.stringify(value)).not.toContain(token);
			expect(inspect(value, { depth: Infinity, showHidden: true })).not.toContain(token);
		}
	});
});
