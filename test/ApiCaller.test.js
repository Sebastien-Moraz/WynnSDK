import { createServer } from 'node:http';
import { inspect } from 'node:util';
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import ApiCaller from '../src/modules/ApiCaller.js';
import WynnApiError from '../src/modules/WynnApiError.js';

const headersFrom = (obj = {}) => ({
	get: jest.fn((name) => {
		const key = Object.keys(obj).find(k => k.toLowerCase() === name.toLowerCase());
		return key === undefined ? null : obj[key];
	})
});

const okResponse = (data, headers = {}) => ({
	status: 200,
	statusText: 'OK',
	ok: true,
	text: jest.fn().mockResolvedValue(JSON.stringify(data)),
	headers: headersFrom(headers)
});

/** Real Response, usable only once. */
const jsonResponse = (data, { status = 200, ...init } = {}) => new Response(JSON.stringify(data), { status, ...init });

/** fetch mock that stays pending until resolved, and honours its signal like the real one. */
const deferredFetch = () => {
	const calls = [];
	const fetch = jest.fn((url, init) => new Promise((resolve, reject) => {
		init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
		calls.push({ url, init, resolve, reject });
	}));
	return { fetch, calls };
};

const flush = () => new Promise(resolve => setImmediate(resolve));

const URL_A = 'https://api.wynncraft.com/v3/a';

describe('ApiCaller', () => {
	let fetchMock;
	let apiCaller;

	beforeEach(() => {
		fetchMock = jest.fn();
		apiCaller = new ApiCaller({ fetch: fetchMock });
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	describe('construction', () => {
		test('instances are independent (no shared token or cache)', () => {
			const a = new ApiCaller({ token: 'secret', fetch: fetchMock });
			const b = new ApiCaller({ fetch: fetchMock });
			a.cache.set('url', 1, 10000);

			expect(b.cache.has('url')).toBe(false);
			expect(a.rateLimiter.limits.SHARED).toBe(120);
			expect(b.rateLimiter.limits.SHARED).toBe(50);
		});

		test('does not send a Content-Type header on GET requests', () => {
			expect(apiCaller.headers['Content-Type']).toBeUndefined();
		});
	});

	describe('request', () => {
		test('fetches and returns data successfully', async () => {
			const mockData = { data: 'test' };
			fetchMock.mockResolvedValue(okResponse(mockData));

			const result = await apiCaller.request('http://test.url');
			expect(fetchMock).toHaveBeenCalledWith('http://test.url', expect.objectContaining({ method: 'GET', signal: expect.any(AbortSignal) }));
			expect(result).toEqual(mockData);
		});

		test('returns cached data if available and not expired', async () => {
			const cachedData = { cached: true };
			apiCaller.cache.set('http://test.url', cachedData, 10000);

			const result = await apiCaller.request('http://test.url');
			expect(fetchMock).not.toHaveBeenCalled();
			expect(result).toEqual(cachedData);
		});

		test('returned data is a copy: mutating it does not alter the cache', async () => {
			apiCaller.cache.set('http://test.url', { a: 1 }, 10000);

			const first = await apiCaller.request('http://test.url');
			first.a = 999;
			first.extra = true;

			const second = await apiCaller.request('http://test.url');
			expect(second).toEqual({ a: 1 });
		});

		test('clears cache and fetches if cache is expired', async () => {
			const mockData = { fresh: true };
			apiCaller.cache.entries.set('http://test.url', { data: { cached: true }, expires: Date.now() - 10000 });
			fetchMock.mockResolvedValue(okResponse(mockData));

			const result = await apiCaller.request('http://test.url');
			expect(fetchMock).toHaveBeenCalled();
			expect(result).toEqual(mockData);
			expect(apiCaller.cache.has('http://test.url')).toBe(false);
		});

		test('deduplicates concurrent identical requests', async () => {
			fetchMock.mockResolvedValue(okResponse({ ok: 1 }));

			const [a, b] = await Promise.all([
				apiCaller.request('http://test.url'),
				apiCaller.request('http://test.url')
			]);
			expect(fetchMock).toHaveBeenCalledTimes(1);
			expect(a).toEqual({ ok: 1 });
			expect(b).toEqual({ ok: 1 });
			expect(a).not.toBe(b);
		});

		test('throws a WynnApiError with status and body if response is not ok', async () => {
			fetchMock.mockResolvedValue({
				status: 404,
				statusText: 'Not Found',
				ok: false,
				text: jest.fn().mockResolvedValue(JSON.stringify({ Error: 'Custom Error Message' })),
				headers: headersFrom()
			});

			const error = await apiCaller.request('http://test.url').catch(e => e);
			expect(error).toBeInstanceOf(WynnApiError);
			expect(error.message).toBe('404 Not Found: Custom Error Message');
			expect(error.status).toBe(404);
			expect(error.url).toBe('http://test.url');
			expect(error.body).toEqual({ Error: 'Custom Error Message' });
		});

		test('wraps network errors in a WynnApiError', async () => {
			fetchMock.mockRejectedValue(new TypeError('fetch failed'));

			const error = await apiCaller.request('http://test.url').catch(e => e);
			expect(error).toBeInstanceOf(WynnApiError);
			expect(error.status).toBeNull();
			expect(error.message).toContain('fetch failed');
		});

		test('reports timeouts explicitly', async () => {
			const timeoutError = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
			fetchMock.mockRejectedValue(timeoutError);

			await expect(apiCaller.request('http://test.url')).rejects.toThrow('Request timed out after 15000ms');
		});

		test('does not log requests by default', async () => {
			const spy = jest.spyOn(console, 'debug').mockImplementation(() => {});
			const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
			fetchMock.mockResolvedValue(okResponse({}));

			await apiCaller.request('http://test.url');
			expect(spy).not.toHaveBeenCalled();
			expect(logSpy).not.toHaveBeenCalled();
			spy.mockRestore();
			logSpy.mockRestore();
		});

		test('logs requests when debug is enabled', async () => {
			const spy = jest.spyOn(console, 'debug').mockImplementation(() => {});
			const debugCaller = new ApiCaller({ fetch: fetchMock, debug: true });
			fetchMock.mockResolvedValue(okResponse({}));

			await debugCaller.request('http://test.url');
			expect(spy).toHaveBeenCalled();
			spy.mockRestore();
		});

		test('caches response if cacheTime option is provided', async () => {
			const mockData = { data: 'test' };
			fetchMock.mockResolvedValue(okResponse(mockData));

			await apiCaller.request('http://test.url', { cacheTime: 10 });
			expect(apiCaller.cache.get('http://test.url').data).toEqual(mockData);
		});

		test('caches response using cache-control header', async () => {
			fetchMock.mockResolvedValue(okResponse({}, { 'cache-control': 'public, max-age=60' }));

			await apiCaller.request('http://test.url');
			expect(apiCaller.cache.has('http://test.url')).toBe(true);
		});

		test('subtracts the Age header from max-age', async () => {
			jest.useFakeTimers();
			const now = Date.now();
			jest.setSystemTime(now);
			fetchMock.mockResolvedValue(okResponse({}, { 'cache-control': 'max-age=60', 'age': '10' }));

			await apiCaller.request('http://test.url');
			expect(apiCaller.cache.entries.get('http://test.url').expires).toBe(now + 50000);
		});

		test('does not cache when Age exceeds max-age', async () => {
			fetchMock.mockResolvedValue(okResponse({}, { 'cache-control': 'max-age=60', 'age': '120' }));

			await apiCaller.request('http://test.url');
			expect(apiCaller.cache.has('http://test.url')).toBe(false);
		});

		test('clearCache empties the cache', () => {
			apiCaller.cache.set('url', 1, 10000);
			apiCaller.clearCache();
			expect(apiCaller.cache.size).toBe(0);
		});
	});

	describe('rate limiting', () => {
		test('retries after 429 without Retry-After (60s default)', async () => {
			jest.useFakeTimers();
			fetchMock
				.mockResolvedValueOnce({ status: 429, ok: false, headers: headersFrom() })
				.mockResolvedValueOnce(okResponse({ success: true }));

			const promise = apiCaller.request('http://test.url');
			await jest.advanceTimersByTimeAsync(65000);

			await expect(promise).resolves.toEqual({ success: true });
			expect(fetchMock).toHaveBeenCalledTimes(2);
		});

		test('retries after 429 using Retry-After seconds', async () => {
			jest.useFakeTimers();
			fetchMock
				.mockResolvedValueOnce({ status: 429, ok: false, headers: headersFrom({ 'Retry-After': '2' }) })
				.mockResolvedValueOnce(okResponse({ success: true }));

			const promise = apiCaller.request('http://test.url');
			await jest.advanceTimersByTimeAsync(3500);

			await expect(promise).resolves.toEqual({ success: true });
			expect(fetchMock).toHaveBeenCalledTimes(2);
		});

		test('does not hot-loop on a non-numeric Retry-After', async () => {
			jest.useFakeTimers();
			fetchMock
				.mockResolvedValueOnce({ status: 429, ok: false, headers: headersFrom({ 'Retry-After': 'garbage' }) })
				.mockResolvedValueOnce(okResponse({ success: true }));

			const promise = apiCaller.request('http://test.url');
			await jest.advanceTimersByTimeAsync(5000);
			expect(fetchMock).toHaveBeenCalledTimes(1);

			await jest.advanceTimersByTimeAsync(60000);
			await expect(promise).resolves.toEqual({ success: true });
		});

		test('pauses the bucket for Retry-After even when ratelimit-* headers leave quota', async () => {
			jest.useFakeTimers();
			const headers = { 'Retry-After': '30', 'ratelimit-limit': '50', 'ratelimit-remaining': '49', 'ratelimit-reset': '60' };
			fetchMock
				.mockResolvedValueOnce({ status: 429, ok: false, headers: headersFrom(headers) })
				.mockResolvedValue(okResponse({}));

			const first = apiCaller.request(URL_A);
			await jest.advanceTimersByTimeAsync(0);
			const second = apiCaller.request('https://api.wynncraft.com/v3/b');

			await jest.advanceTimersByTimeAsync(29999);
			expect(fetchMock).toHaveBeenCalledTimes(1);

			await jest.advanceTimersByTimeAsync(2000);
			await Promise.all([first, second]);
			expect(fetchMock).toHaveBeenCalledTimes(3);
		});

		test('gives up after maxRetries 429 responses', async () => {
			jest.useFakeTimers();
			const caller = new ApiCaller({ fetch: fetchMock, maxRetries: 2 });
			fetchMock.mockResolvedValue({ status: 429, ok: false, text: async () => '', headers: headersFrom({ 'Retry-After': '1' }) });

			const promise = caller.request('http://test.url').catch(e => e);
			await jest.advanceTimersByTimeAsync(10000);

			const error = await promise;
			expect(error).toBeInstanceOf(WynnApiError);
			expect(error.status).toBe(429);
			expect(fetchMock).toHaveBeenCalledTimes(3);
		});

		test('uses the bucket of the requested API path', async () => {
			fetchMock.mockResolvedValue(okResponse({}));
			await apiCaller.request(`${apiCaller.url}/guild/x`);
			expect(apiCaller.rateLimiter.timestamps.GUILD).toHaveLength(1);
			expect(apiCaller.rateLimiter.timestamps.SHARED).toHaveLength(0);
		});

		test('respects internal rate limit', async () => {
			jest.useFakeTimers();
			const now = performance.now();
			apiCaller.rateLimiter.limits.SHARED = 120;
			for (let i = 0; i < 120; i++) {
				apiCaller.rateLimiter.timestamps.SHARED.push(now - 30000);
			}
			fetchMock.mockResolvedValue(okResponse({ success: true }));

			const promise = apiCaller.request('http://test.url');
			await jest.advanceTimersByTimeAsync(1000);
			expect(fetchMock).not.toHaveBeenCalled();

			await jest.advanceTimersByTimeAsync(35000);
			await expect(promise).resolves.toEqual({ success: true });
			expect(fetchMock).toHaveBeenCalledTimes(1);
		});

		test('updates the limit of the bucket reported by the API only', async () => {
			fetchMock.mockResolvedValue(okResponse({}, {
				'ratelimit-bucket': 'player',
				'ratelimit-limit': '80',
				'ratelimit-remaining': '79',
				'ratelimit-reset': '60'
			}));

			await apiCaller.request(`${apiCaller.url}/player/Salted`);
			expect(apiCaller.rateLimiter.limits.PLAYER).toBe(80);
			expect(apiCaller.rateLimiter.limits.GUILD).toBe(50);
		});
	});

	describe('token safety', () => {
		const sentHeaders = () => fetchMock.mock.calls[0][1].headers;

		test('sends the trimmed token to the API', async () => {
			fetchMock.mockResolvedValue(okResponse({}));
			await new ApiCaller({ token: ' s3cret\n', fetch: fetchMock }).request(URL_A);
			expect(sentHeaders().Authorization).toBe('Bearer s3cret');
		});

		test.each([
			'http://other-host/',
			'http://api.wynncraft.com/v3/a',
			'https://api.wynncraft.com.evil.test/v3/a',
			'https://api.wynncraft.com@evil.test/v3/a',
			'not a url',
		])('never sends the token to %s', async (url) => {
			fetchMock.mockResolvedValue(okResponse({}));
			await new ApiCaller({ token: 's3cret', fetch: fetchMock }).request(url);
			expect(sentHeaders()).not.toHaveProperty('Authorization');
		});

		test.each(['GET', 'POST'])('auth: false omits the token on %s requests', async (method) => {
			fetchMock.mockResolvedValue(okResponse({}));
			await new ApiCaller({ token: 's3cret', fetch: fetchMock }).request(URL_A, { method, auth: false });
			expect(sentHeaders()).not.toHaveProperty('Authorization');
		});

		test('auth: false still omits the token when retrying after a 429', async () => {
			jest.useFakeTimers();
			fetchMock
				.mockResolvedValueOnce({ status: 429, ok: false, headers: headersFrom({ 'Retry-After': '1' }) })
				.mockResolvedValueOnce(okResponse({}));
			const promise = new ApiCaller({ token: 's3cret', fetch: fetchMock }).request(URL_A, { method: 'POST', auth: false });
			await jest.advanceTimersByTimeAsync(3000);
			await promise;

			expect(fetchMock).toHaveBeenCalledTimes(2);
			for (const [, init] of fetchMock.mock.calls) {
				expect(init.headers).not.toHaveProperty('Authorization');
			}
		});

		test('is not exposed by the instance', () => {
			const caller = new ApiCaller({ token: 's3cret', fetch: fetchMock });
			expect(caller.headers).not.toHaveProperty('Authorization');
			expect(JSON.stringify(caller)).not.toContain('s3cret');
			expect(inspect(caller, { depth: null, showHidden: true })).not.toContain('s3cret');
		});

		test.each([null, undefined, '', '   '])('%p means unauthenticated', async (token) => {
			fetchMock.mockResolvedValue(okResponse({}));
			const caller = new ApiCaller({ token, fetch: fetchMock });
			await caller.request(URL_A);
			expect(sentHeaders()).not.toHaveProperty('Authorization');
			expect(caller.rateLimiter.limits.SHARED).toBe(50);
		});

		test.each(['s3cret\r\nX-Evil: 1', 's3cret\0', 's3 cret', 's3cret\u00e9', 42, {}, false])(
			'rejects invalid token %j without leaking it', (token) => {
				let error;
				try {
					new ApiCaller({ token, fetch: fetchMock });
				} catch (e) {
					error = e;
				}
				expect(error).toBeInstanceOf(TypeError);
				expect(error.message).toBe('Invalid API token');
				expect(inspect(error)).not.toContain('s3cret');
			});
	});

	describe('options validation', () => {
		test('defaults', () => {
			expect(apiCaller).toMatchObject({ timeout: 15000, maxRetries: 3, maxRetryDelay: 120000, clone: true });
		});

		test.each([0, -1, NaN, Infinity, 2147483648, '1000', null])('rejects timeout and maxRetryDelay %p', (value) => {
			expect(() => new ApiCaller({ fetch: fetchMock, timeout: value })).toThrow(RangeError);
			expect(() => new ApiCaller({ fetch: fetchMock, maxRetryDelay: value })).toThrow(RangeError);
		});

		test.each([NaN, -1, 1.5, Infinity, '3', null])('rejects maxRetries %p', (maxRetries) => {
			expect(() => new ApiCaller({ fetch: fetchMock, maxRetries })).toThrow(RangeError);
		});

		test('rejects a non-boolean clone', () => {
			expect(() => new ApiCaller({ fetch: fetchMock, clone: 'no' })).toThrow(TypeError);
		});

		test('accepts boundaries and fractional timeouts', async () => {
			new ApiCaller({ fetch: fetchMock, timeout: 2147483647, maxRetryDelay: 2147483647, maxRetries: 0 });
			fetchMock.mockResolvedValue(okResponse({ ok: 1 }));
			const caller = new ApiCaller({ fetch: fetchMock, timeout: 1500.5 });
			await expect(caller.request(URL_A)).resolves.toEqual({ ok: 1 });
		});
	});

	describe('cache control', () => {
		const cacheable = () => okResponse({ v: { n: 1 } }, { 'cache-control': 'max-age=60' });

		test('cacheTime: 0 disables caching despite Cache-Control', async () => {
			fetchMock.mockImplementation(async () => cacheable());
			await apiCaller.request(URL_A, { cacheTime: 0 });
			expect(apiCaller.cache.size).toBe(0);
			await apiCaller.request(URL_A, { cacheTime: 0 });
			expect(fetchMock).toHaveBeenCalledTimes(2);
		});

		test('cacheTime is expressed in seconds', async () => {
			jest.useFakeTimers();
			fetchMock.mockResolvedValue(okResponse({}));
			await apiCaller.request(URL_A, { cacheTime: 5 });
			jest.advanceTimersByTime(4999);
			expect(apiCaller.cache.has(URL_A)).toBe(true);
			jest.advanceTimersByTime(1);
			expect(apiCaller.cache.has(URL_A)).toBe(false);
		});

		test('mutating the first response does not alter the cache', async () => {
			fetchMock.mockResolvedValue(cacheable());
			(await apiCaller.request(URL_A)).v.n = 999;
			expect(await apiCaller.request(URL_A)).toEqual({ v: { n: 1 } });
		});

		test('clone: false shares references, per request or per instance', async () => {
			fetchMock.mockImplementation(async () => cacheable());
			const first = await apiCaller.request(URL_A, { clone: false });
			expect(await apiCaller.request(URL_A, { clone: false })).toBe(first);
			expect(await apiCaller.request(URL_A)).not.toBe(first);

			const caller = new ApiCaller({ fetch: fetchMock, clone: false });
			const shared = await caller.request(URL_A);
			expect(await caller.request(URL_A)).toBe(shared);
			expect(await caller.request(URL_A, { clone: true })).not.toBe(shared);
		});

		test('clearCache prevents in-flight responses from repopulating the cache', async () => {
			const { fetch, calls } = deferredFetch();
			const caller = new ApiCaller({ fetch });

			const before = caller.request(URL_A, { cacheTime: 60 });
			await flush();
			caller.clearCache();
			expect(caller.inFlight.size).toBe(0);

			const after = caller.request(URL_A, { cacheTime: 60 });
			await flush();
			expect(fetch).toHaveBeenCalledTimes(2);

			calls[0].resolve(jsonResponse('old'));
			await expect(before).resolves.toBe('old');
			expect(caller.cache.size).toBe(0);
			// The old request must not unregister the new one.
			expect(caller.inFlight.size).toBe(1);

			calls[1].resolve(jsonResponse('new'));
			await expect(after).resolves.toBe('new');
			expect(caller.cache.get(URL_A).data).toBe('new');
			expect(caller.inFlight.size).toBe(0);
		});

		test('failed requests are not kept in flight', async () => {
			fetchMock.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(okResponse(1));
			await expect(apiCaller.request(URL_A)).rejects.toThrow('down');
			expect(apiCaller.inFlight.size).toBe(0);
			await expect(apiCaller.request(URL_A)).resolves.toBe(1);
		});
	});

	describe('methods other than GET', () => {
		test('bypass the cache and the deduplication', async () => {
			fetchMock.mockImplementation(async () => okResponse('posted', { 'cache-control': 'max-age=60' }));
			apiCaller.cache.set(URL_A, 'cached', 10000);

			const results = await Promise.all([
				apiCaller.request(URL_A, { method: 'POST', body: { q: 1 } }),
				apiCaller.request(URL_A, { method: 'post', body: { q: 2 } }),
			]);
			expect(results).toEqual(['posted', 'posted']);
			expect(fetchMock.mock.calls.map(([, init]) => [init.method, init.body])).toEqual([
				['POST', '{"q":1}'],
				['POST', '{"q":2}'],
			]);
			expect(apiCaller.inFlight.size).toBe(0);
			expect(apiCaller.cache.get(URL_A).data).toBe('cached');
		});

		test('send JSON content types for objects and strings only', async () => {
			fetchMock.mockImplementation(async () => okResponse({}));
			const bytes = new Uint8Array([1]);
			for (const body of [[1], '{"raw":true}', bytes]) {
				await apiCaller.request(URL_A, { method: 'POST', body });
			}
			expect(fetchMock.mock.calls.map(([, init]) => [init.body, init.headers['Content-Type']])).toEqual([
				['[1]', 'application/json'],
				['{"raw":true}', 'application/json'],
				[bytes, undefined],
			]);
		});

		test('send URLSearchParams as a form-urlencoded string', async () => {
			fetchMock.mockImplementation(async () => okResponse({}));
			const body = new URLSearchParams({ grant_type: 'authorization_code', code: 'a b&c=d/é' });
			await apiCaller.request(URL_A, { method: 'POST', body });

			const [, init] = fetchMock.mock.calls[0];
			expect(init.body).toBe('grant_type=authorization_code&code=a+b%26c%3Dd%2F%C3%A9');
			expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
			expect(apiCaller.headers['Content-Type']).toBeUndefined();
		});

		test('send an empty URLSearchParams as an empty form body', async () => {
			fetchMock.mockResolvedValue(okResponse({}));
			await apiCaller.request(URL_A, { method: 'POST', body: new URLSearchParams() });

			const [, init] = fetchMock.mock.calls[0];
			expect(init.body).toBe('');
			expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
		});

		test('return null on 204 No Content', async () => {
			fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
			await expect(apiCaller.request(URL_A, { method: 'DELETE' })).resolves.toBeNull();
		});
	});

	describe('error bodies', () => {
		const messageFor = async (body) => {
			fetchMock.mockResolvedValue(jsonResponse(body, { status: 400 }));
			return (await apiCaller.request(URL_A).catch(e => e)).message;
		};

		test.each([
			[{ error: 'Bad', detail: 'Missing name' }, '400: Bad: Missing name'],
			[{ detail: 'Only detail' }, '400: Only detail'],
			[{ Error: { code: 1 } }, '400: {"code":1}'],
			[{ error: 'Bad', detail: { field: ['x'] } }, '400: Bad: {"field":["x"]}'],
			[{ other: 1 }, '400: {"other":1}'],
			['text', '400: text'],
		])('%j is described as %s', async (body, message) => {
			expect(await messageFor(body)).toBe(message);
		});

		test('handles non-JSON error responses', async () => {
			fetchMock.mockResolvedValue(new Response('<html>', { status: 502, statusText: 'Bad Gateway' }));
			await expect(apiCaller.request(URL_A)).rejects.toMatchObject({
				message: '502 Bad Gateway: Non-JSON error response', status: 502, body: null,
			});
		});

		test('reports invalid JSON on success', async () => {
			fetchMock.mockResolvedValue(new Response('{oops'));
			await expect(apiCaller.request(URL_A)).rejects.toMatchObject({
				message: '200: Invalid JSON response', status: 200, cause: expect.objectContaining({ name: 'SyntaxError' }),
			});
		});
	});

	describe('failures while reading the body', () => {
		let server;
		let onRequest;
		let baseUrl;

		beforeEach(async () => {
			server = createServer((req, res) => {
				res.writeHead(200, { 'Content-Type': 'application/json' });
				res.write('{"partial":');
				onRequest(res);
			});
			await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
			baseUrl = `http://127.0.0.1:${server.address().port}/`;
		});

		afterEach(() => {
			server.closeAllConnections();
			return new Promise(resolve => server.close(resolve));
		});

		test('a timeout is reported as such', async () => {
			onRequest = () => {};
			const error = await new ApiCaller({ timeout: 100 }).request(baseUrl).catch(e => e);
			expect(error).toBeInstanceOf(WynnApiError);
			expect(error).toMatchObject({ status: null, message: 'Request timed out after 100ms' });
		});

		test('a dropped connection is a network error', async () => {
			onRequest = (res) => setTimeout(() => res.destroy(), 20);
			const error = await new ApiCaller().request(baseUrl).catch(e => e);
			expect(error).toBeInstanceOf(WynnApiError);
			expect(error.status).toBeNull();
			expect(error.message).toMatch(/^Network error: /);
		});

		test('aborting the only caller cancels the transfer', async () => {
			const closed = new Promise(resolve => {
				onRequest = (res) => {
					res.on('close', resolve);
					setTimeout(() => controller.abort(reason), 20);
				};
			});
			const controller = new AbortController();
			const reason = new Error('cancelled');
			await expect(new ApiCaller().request(baseUrl, { signal: controller.signal })).rejects.toBe(reason);
			await closed;
		});
	});

	describe('429 handling', () => {
		const tooMany = (headers = {}, body = { error: 'Slow down' }) => jsonResponse(body, { status: 429, headers });
		const rateLimitHeaders = { 'ratelimit-limit': '50', 'ratelimit-remaining': '40', 'ratelimit-reset': '2' };

		test('cancels the unread body before retrying', async () => {
			jest.useFakeTimers();
			const response = tooMany({ 'retry-after': '1' });
			const cancel = jest.spyOn(response.body, 'cancel').mockRejectedValue(new Error('ignored'));
			fetchMock.mockResolvedValueOnce(response).mockResolvedValueOnce(okResponse(1));

			const promise = apiCaller.request(URL_A);
			await jest.advanceTimersByTimeAsync(0);
			expect(cancel).toHaveBeenCalledTimes(1);
			await jest.advanceTimersByTimeAsync(2300);
			await expect(promise).resolves.toBe(1);
		});

		test('exposes the body of the final 429', async () => {
			fetchMock.mockResolvedValue(tooMany({ 'retry-after': '1' }));
			const caller = new ApiCaller({ fetch: fetchMock, maxRetries: 0 });
			await expect(caller.request(URL_A)).rejects.toMatchObject({
				status: 429, body: { error: 'Slow down' }, message: 'Rate limited (429) after 1 attempts',
			});
		});

		test.each(['121', '99999999999', '9'.repeat(400)])('fails at once when Retry-After (%s) exceeds maxRetryDelay', async (value) => {
			fetchMock.mockResolvedValue(tooMany({ 'retry-after': value }));
			await expect(apiCaller.request(URL_A)).rejects.toMatchObject({ status: 429, body: { error: 'Slow down' } });
			expect(fetchMock).toHaveBeenCalledTimes(1);
			// Other requests must not hang for that long either.
			fetchMock.mockResolvedValue(okResponse(1));
			await expect(apiCaller.request(`${URL_A}/b`)).resolves.toBe(1);
		});

		test('caps the delay to what setTimeout supports', async () => {
			jest.useFakeTimers();
			const spy = jest.spyOn(globalThis, 'setTimeout');
			fetchMock.mockResolvedValue(tooMany({ 'retry-after': '2147483.647' }));
			const caller = new ApiCaller({ fetch: fetchMock, maxRetryDelay: 2147483647 });
			const controller = new AbortController();
			const promise = caller.request(URL_A, { signal: controller.signal }).catch(e => e);
			await jest.advanceTimersByTimeAsync(1000);
			expect(spy).toHaveBeenLastCalledWith(expect.any(Function), 2147483647);
			expect(fetchMock).toHaveBeenCalledTimes(1);
			controller.abort();
			await promise;
			spy.mockRestore();
		});

		test('ignores an epoch in ratelimit-reset', async () => {
			jest.useFakeTimers();
			fetchMock.mockResolvedValueOnce(tooMany({ 'ratelimit-reset': '1767225600' })).mockResolvedValueOnce(okResponse(1));
			const promise = apiCaller.request(URL_A);
			await jest.advanceTimersByTimeAsync(62000);
			await expect(promise).resolves.toBe(1);
		});

		test('without ratelimit headers, pauses the whole bucket', async () => {
			jest.useFakeTimers();
			fetchMock.mockResolvedValueOnce(tooMany({ 'retry-after': '5' })).mockImplementation(async () => okResponse(1));
			const first = apiCaller.request(URL_A);
			await jest.advanceTimersByTimeAsync(0);

			const second = apiCaller.request(`${URL_A}/b`);
			const otherBucket = apiCaller.request(`${apiCaller.url}/guild/x`);
			await jest.advanceTimersByTimeAsync(4900);
			await otherBucket;
			expect(fetchMock).toHaveBeenCalledTimes(2);

			await jest.advanceTimersByTimeAsync(2000);
			await expect(Promise.all([first, second])).resolves.toEqual([1, 1]);
		});

		test('with ratelimit headers, still pauses for the requested delay', async () => {
			jest.useFakeTimers();
			const pause = jest.spyOn(apiCaller.rateLimiter, 'pauseBucket');
			fetchMock.mockResolvedValueOnce(tooMany(rateLimitHeaders)).mockResolvedValueOnce(okResponse(1));
			const promise = apiCaller.request(URL_A);
			await jest.advanceTimersByTimeAsync(3300);
			await expect(promise).resolves.toBe(1);
			expect(pause).toHaveBeenCalledWith(URL_A, 2000);
		});
	});

	describe('signal', () => {
		test('an already aborted signal rejects without any request, even when cached', async () => {
			apiCaller.cache.set(URL_A, 1, 10000);
			const signal = AbortSignal.abort();
			await expect(apiCaller.request(URL_A, { signal })).rejects.toBe(signal.reason);
			expect(fetchMock).not.toHaveBeenCalled();
		});

		test('aborting one caller does not affect the others', async () => {
			const { fetch, calls } = deferredFetch();
			const caller = new ApiCaller({ fetch });
			const controller = new AbortController();
			// The aborted caller is the one that started the request.
			const aborted = caller.request(URL_A, { signal: controller.signal, cacheTime: 60 });
			const kept = caller.request(URL_A, { signal: new AbortController().signal });
			const plain = caller.request(URL_A);
			await flush();

			controller.abort();
			await expect(aborted).rejects.toBe(controller.signal.reason);
			expect(calls[0].init.signal.aborted).toBe(false);

			calls[0].resolve(jsonResponse({ ok: 1 }));
			await expect(Promise.all([kept, plain])).resolves.toEqual([{ ok: 1 }, { ok: 1 }]);
			expect(fetch).toHaveBeenCalledTimes(1);
			expect(caller.cache.has(URL_A)).toBe(true);
		});

		test('the shared request is cancelled once every caller aborted', async () => {
			const { fetch, calls } = deferredFetch();
			const caller = new ApiCaller({ fetch });
			const controllers = [new AbortController(), new AbortController()];
			const promises = controllers.map(({ signal }) => caller.request(URL_A, { signal }).catch(e => e));
			await flush();

			controllers[0].abort();
			expect(calls[0].init.signal.aborted).toBe(false);
			controllers[1].abort();
			expect(calls[0].init.signal.aborted).toBe(true);

			// A new caller starts afresh instead of joining the cancelled request.
			const fresh = caller.request(URL_A);
			await Promise.all(promises);
			await flush();
			expect(fetch).toHaveBeenCalledTimes(2);
			calls[1].resolve(jsonResponse('fresh'));
			await expect(fresh).resolves.toBe('fresh');
		});

		test('cancels a POST request', async () => {
			const { fetch, calls } = deferredFetch();
			const controller = new AbortController();
			const promise = new ApiCaller({ fetch }).request(URL_A, { method: 'POST', signal: controller.signal });
			await flush();
			controller.abort(new Error('changed my mind'));
			await expect(promise).rejects.toThrow('changed my mind');
			expect(calls[0].init.signal.aborted).toBe(true);
		});

		test('errors still reach callers that passed a signal', async () => {
			fetchMock.mockRejectedValue(new Error('down'));
			await expect(apiCaller.request(URL_A, { signal: new AbortController().signal })).rejects.toBeInstanceOf(WynnApiError);
		});

		test('interrupts the wait before a retry', async () => {
			jest.useFakeTimers();
			fetchMock.mockResolvedValue(jsonResponse({}, { status: 429, headers: { 'retry-after': '60' } }));
			const controller = new AbortController();
			const promise = apiCaller.request(URL_A, { signal: controller.signal }).catch(e => e);
			await jest.advanceTimersByTimeAsync(1000);
			controller.abort();
			expect(await promise).toBe(controller.signal.reason);
			await jest.advanceTimersByTimeAsync(0);
			expect(jest.getTimerCount()).toBe(0);
			expect(fetchMock).toHaveBeenCalledTimes(1);
		});

		test('interrupts the wait for a rate limit slot', async () => {
			apiCaller.rateLimiter.pauseBucket('SHARED', 60000);
			const controller = new AbortController();
			const promise = apiCaller.request(URL_A, { signal: controller.signal });
			await flush();
			controller.abort();
			await expect(promise).rejects.toBe(controller.signal.reason);
			expect(fetchMock).not.toHaveBeenCalled();
		});
	});
});
