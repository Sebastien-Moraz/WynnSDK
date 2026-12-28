import { afterEach, describe, expect, jest, test } from '@jest/globals';
import RateLimiter, { BUCKETS, sleep } from '../src/modules/RateLimiter.js';

const headers = (obj) => ({ get: (name) => obj[name.toLowerCase()] ?? null });

describe('RateLimiter', () => {
	afterEach(() => jest.useRealTimers());

	test('classifies API paths into buckets', () => {
		expect(RateLimiter.bucketFor('/player/x')).toBe('PLAYER');
		expect(RateLimiter.bucketFor('/guild/x')).toBe('GUILD');
		expect(RateLimiter.bucketFor('/item/search/x')).toBe('SHARED');
		expect(RateLimiter.bucketFor('/leaderboards/x')).toBe('LEADERBOARDS');
		expect(RateLimiter.bucketFor('/map/quests')).toBe('MAP');
		expect(RateLimiter.bucketFor('/search/x')).toBe('SHARED');
		expect(RateLimiter.bucketFor('/player?identifier=uuid')).toBe('PLAYER');
		expect(RateLimiter.bucketFor('/players')).toBe('SHARED');
	});

	test('classifies full URLs and bucket names', () => {
		expect(RateLimiter.bucketFor('https://api.wynncraft.com/v3/player?identifier=uuid')).toBe('PLAYER');
		expect(RateLimiter.bucketFor('https://api.wynncraft.com/v3/item/database?page=1')).toBe('SHARED');
		expect(RateLimiter.bucketFor('https://other.test/v3/player/x')).toBe('SHARED');
		expect(RateLimiter.bucketFor('GUILD')).toBe('GUILD');
	});

	test.each([
		['/item/recipe/x', 'ITEMS'],
		['https://api.wynncraft.com/v3/item/recipe/x?y=1', 'ITEMS'],
		['/oauth/token', 'RESTRICTED'],
		['/oauth/token/', 'RESTRICTED'],
		['https://api.wynncraft.com/v3/oauth/token?x=1', 'RESTRICTED'],
		['RESTRICTED', 'RESTRICTED'],
		['/oauth/tokens', 'SHARED'],
		['/oauth/authorize', 'SHARED'],
		['/item/database', 'SHARED'],
		['/item/search', 'SHARED'],
		['/item/sets', 'SHARED'],
		['/item/metadata', 'SHARED'],
	])('classifies %s as %s', (target, bucket) => {
		expect(RateLimiter.bucketFor(target)).toBe(bucket);
	});

	test('has an independent RESTRICTED bucket, synced from the API headers', async () => {
		expect(BUCKETS).toContain('RESTRICTED');
		const limiter = new RateLimiter(50);
		await limiter.acquire('/oauth/token');
		expect(limiter.timestamps.RESTRICTED).toHaveLength(1);
		expect(limiter.timestamps.SHARED).toHaveLength(0);

		expect(limiter.sync(headers({
			'ratelimit-bucket': 'RESTRICTED',
			'ratelimit-limit': '10',
			'ratelimit-remaining': '7',
			'ratelimit-reset': '30'
		}), '/oauth/token')).toBe(true);
		expect(limiter.limits.RESTRICTED).toBe(10);
		expect(limiter.timestamps.RESTRICTED).toHaveLength(3);
		expect(limiter.limits.SHARED).toBe(50);
	});

	test('acquire resolves immediately while under the limit', async () => {
		const limiter = new RateLimiter(2);
		await limiter.acquire('SHARED');
		await limiter.acquire('SHARED');
		expect(limiter.timestamps.SHARED).toHaveLength(2);
	});

	test('acquire waits for the window to free a slot', async () => {
		jest.useFakeTimers();
		const now = performance.now();
		const limiter = new RateLimiter(120);
		for (let i = 0; i < 120; i++) limiter.timestamps.SHARED.push(now - 30000);

		let acquired = false;
		const promise = limiter.acquire('SHARED').then(() => { acquired = true; });
		await jest.advanceTimersByTimeAsync(1000);
		expect(acquired).toBe(false);

		await jest.advanceTimersByTimeAsync(35000);
		await promise;
		expect(acquired).toBe(true);
	});

	test('buckets are independent', async () => {
		const limiter = new RateLimiter(1);
		await limiter.acquire('PLAYER');
		await limiter.acquire('GUILD');
		expect(limiter.timestamps.PLAYER).toHaveLength(1);
		expect(limiter.timestamps.GUILD).toHaveLength(1);
	});

	test('sync updates only the bucket reported by the API', () => {
		const limiter = new RateLimiter(50);
		limiter.sync(headers({
			'ratelimit-bucket': 'player',
			'ratelimit-limit': '80',
			'ratelimit-remaining': '79',
			'ratelimit-reset': '60'
		}), 'SHARED');
		expect(limiter.limits.PLAYER).toBe(80);
		expect(limiter.limits.SHARED).toBe(50);
	});

	test('sync reserves requests consumed by other clients', () => {
		const limiter = new RateLimiter(50);
		limiter.sync(headers({
			'ratelimit-limit': '50',
			'ratelimit-remaining': '40',
			'ratelimit-reset': '30'
		}), 'GUILD');
		expect(limiter.timestamps.GUILD).toHaveLength(10);
	});

	test('sync ignores incomplete or unknown headers', () => {
		const limiter = new RateLimiter(50);
		limiter.sync(headers({ 'ratelimit-limit': '10' }), 'SHARED');
		limiter.sync(headers({
			'ratelimit-bucket': 'unknown',
			'ratelimit-limit': '10',
			'ratelimit-remaining': '1',
			'ratelimit-reset': '1'
		}), 'SHARED');
		limiter.sync(undefined, 'SHARED');
		expect(limiter.limits.SHARED).toBe(50);
	});

	describe('hostile limits', () => {
		const sync = (limiter, limit, remaining, reset) => limiter.sync(headers({
			'ratelimit-limit': String(limit),
			'ratelimit-remaining': String(remaining),
			'ratelimit-reset': String(reset),
		}), 'SHARED');

		test.each([[0, 1], [-5, 1], [NaN, 1], [2.9, 2], [1e9, 10000]])('constructor clamps %p to %p', (limit, expected) => {
			expect(new RateLimiter(limit).limits.SHARED).toBe(expected);
		});

		test('limit: 0 waits instead of spinning', async () => {
			jest.useFakeTimers();
			const limiter = new RateLimiter(50);
			sync(limiter, 0, 0, 30);
			expect(limiter.limits.SHARED).toBe(1);

			let acquired = false;
			const promise = limiter.acquire('SHARED').then(() => { acquired = true; });
			await jest.advanceTimersByTimeAsync(29000);
			expect(acquired).toBe(false);
			await jest.advanceTimersByTimeAsync(1200);
			await promise;
		});

		test('acquire sleeps a full window if a limit is forced to 0', async () => {
			jest.useFakeTimers();
			const limiter = new RateLimiter(1);
			limiter.limits.SHARED = 0;
			const spy = jest.spyOn(globalThis, 'setTimeout');
			const controller = new AbortController();
			const promise = limiter.acquire('SHARED', controller.signal).catch(e => e);
			expect(spy).toHaveBeenCalledWith(expect.any(Function), 60000);
			controller.abort();
			await promise;
			spy.mockRestore();
		});

		test('a huge limit reserves a bounded number of slots', () => {
			const limiter = new RateLimiter(50);
			sync(limiter, 1e12, 0, 30);
			expect(limiter.limits.SHARED).toBe(10000);
			expect(limiter.timestamps.SHARED).toHaveLength(10000);
		});

		test('a negative remaining counts as 0', () => {
			const limiter = new RateLimiter(50);
			sync(limiter, 50, -100, 30);
			expect(limiter.timestamps.SHARED).toHaveLength(50);
		});

		test.each([1767225600, 61, -1])('does not reserve slots for an out-of-range reset (%p)', (reset) => {
			const limiter = new RateLimiter(50);
			expect(sync(limiter, 50, 0, reset)).toBe(false);
			expect(limiter.timestamps.SHARED).toHaveLength(0);
		});

		test('keeps timestamps in ascending order', async () => {
			jest.useFakeTimers();
			const limiter = new RateLimiter(50);
			await limiter.acquire('SHARED');
			jest.advanceTimersByTime(10000);
			await limiter.acquire('SHARED');
			expect(sync(limiter, 50, 45, 55)).toBe(true);
			const { SHARED } = limiter.timestamps;
			expect(SHARED).toHaveLength(5);
			expect(SHARED).toEqual([...SHARED].sort((a, b) => a - b));
		});
	});

	test('is not affected by system clock changes', async () => {
		jest.useFakeTimers();
		const limiter = new RateLimiter(1);
		await limiter.acquire('SHARED');
		jest.setSystemTime(Date.now() - 3600000);

		const promise = limiter.acquire('SHARED');
		await jest.advanceTimersByTimeAsync(60200);
		await promise;
	});

	describe('pauseBucket', () => {
		test('blocks only the bucket of the URL, for the longest requested time', async () => {
			jest.useFakeTimers();
			const limiter = new RateLimiter(50);
			limiter.pauseBucket('https://api.wynncraft.com/v3/player/x', 5000);
			limiter.pauseBucket('PLAYER', 1000);
			limiter.pauseBucket('PLAYER', NaN);

			let acquired = false;
			const promise = limiter.acquire('/player/y').then(() => { acquired = true; });
			await limiter.acquire('GUILD');
			await jest.advanceTimersByTimeAsync(4900);
			expect(acquired).toBe(false);
			await jest.advanceTimersByTimeAsync(200);
			await promise;
		});
	});

	describe('cancellation', () => {
		test('acquire rejects without reserving a slot when aborted', async () => {
			const limiter = new RateLimiter(1);
			const signal = AbortSignal.abort();
			await expect(limiter.acquire('SHARED', signal)).rejects.toBe(signal.reason);
			expect(limiter.timestamps.SHARED).toHaveLength(0);

			await limiter.acquire('SHARED');
			const controller = new AbortController();
			const promise = limiter.acquire('SHARED', controller.signal);
			controller.abort();
			await expect(promise).rejects.toBe(controller.signal.reason);
			expect(limiter.timestamps.SHARED).toHaveLength(1);
		});

		test('sleep rejects at once when already aborted, and detaches its listener when done', async () => {
			const aborted = AbortSignal.abort();
			await expect(sleep(1000, aborted)).rejects.toBe(aborted.reason);

			const { signal } = new AbortController();
			const remove = jest.spyOn(signal, 'removeEventListener');
			await sleep(1, signal);
			expect(remove).toHaveBeenCalledTimes(1);
		});

		test('sleep never overflows setTimeout', async () => {
			jest.useFakeTimers();
			let done = false;
			sleep(1e15).then(() => { done = true; });
			await jest.advanceTimersByTimeAsync(100000);
			expect(done).toBe(false);
		});
	});
});
