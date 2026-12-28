import { afterEach, describe, expect, jest, test } from '@jest/globals';
import ResponseCache from '../src/modules/ResponseCache.js';

describe('ResponseCache', () => {
	afterEach(() => jest.useRealTimers());

	test('stores and returns values until they expire', () => {
		jest.useFakeTimers();
		const cache = new ResponseCache();
		cache.set('a', { v: 1 }, 10000);

		expect(cache.get('a')).toEqual({ hit: true, data: { v: 1 } });
		jest.advanceTimersByTime(10001);
		expect(cache.get('a')).toEqual({ hit: false });
		expect(cache.has('a')).toBe(false);
	});

	test('does not store values with a non-positive TTL', () => {
		const cache = new ResponseCache();
		cache.set('a', 1, 0);
		cache.set('b', 1, -5);
		cache.set('c', 1, NaN);
		expect(cache.size).toBe(0);
	});

	test('returns copies so callers cannot mutate cached data', () => {
		const cache = new ResponseCache();
		cache.set('a', { v: 1 }, 10000);
		cache.get('a').data.v = 999;
		expect(cache.get('a').data).toEqual({ v: 1 });
	});

	test('sweep removes expired entries', () => {
		const cache = new ResponseCache();
		cache.entries.set('old', { data: 1, expires: Date.now() - 1000 });
		cache.set('new', 2, 10000);
		cache.sweep();
		expect(cache.has('old')).toBe(false);
		expect(cache.has('new')).toBe(true);
	});

	test('has() is false for expired entries, and drops them', () => {
		const cache = new ResponseCache();
		cache.entries.set('old', { data: 1, expires: Date.now() - 1 });
		expect(cache.has('old')).toBe(false);
		expect(cache.size).toBe(0);
	});

	test('set evicts the oldest entries above maxEntries', () => {
		const cache = new ResponseCache();
		for (let i = 0; i < 600; i++) cache.set(`url${i}`, i, 10000);
		expect(cache.size).toBe(500);
		expect(cache.has('url99')).toBe(false);
		expect(cache.has('url100')).toBe(true);
	});

	test('set evicts expired entries before fresh ones', () => {
		const cache = new ResponseCache({ maxEntries: 2 });
		cache.set('fresh', 1, 10000);
		cache.entries.set('expired', { data: 1, expires: Date.now() - 1 });
		cache.set('new', 1, 10000);
		expect([...cache.entries.keys()]).toEqual(['fresh', 'new']);
	});

	test('setting an existing key makes it the most recent, without evicting another', () => {
		const cache = new ResponseCache({ maxEntries: 2 });
		cache.set('a', 1, 10000);
		cache.set('b', 1, 10000);
		cache.set('a', 2, 10000);
		expect(cache.size).toBe(2);
		cache.set('c', 1, 10000);
		expect([...cache.entries.keys()]).toEqual(['a', 'c']);
	});

	test('maxEntries: 0 stores nothing', () => {
		const cache = new ResponseCache({ maxEntries: 0 });
		cache.set('a', 1, 10000);
		expect(cache.size).toBe(0);
	});

	test('get does not scan the whole cache', () => {
		const cache = new ResponseCache();
		for (let i = 0; i < 200; i++) cache.set(`url${i}`, i, 10000);
		const spy = jest.spyOn(cache, 'sweep');
		cache.get('url0');
		expect(spy).not.toHaveBeenCalled();
	});

	test('copies on write, so later mutations do not alter the cache', () => {
		const cache = new ResponseCache();
		const data = { v: 1 };
		cache.set('a', data, 10000);
		data.v = 999;
		expect(cache.get('a').data).toEqual({ v: 1 });
	});

	test('clone can be disabled per instance or per call', () => {
		const data = { v: 1 };
		const raw = new ResponseCache({ clone: false });
		raw.set('a', data, 10000);
		expect(raw.get('a').data).toBe(data);
		expect(raw.get('a', { clone: true }).data).not.toBe(data);
		raw.set('b', data, 10000, { clone: true });
		expect(raw.get('b').data).not.toBe(data);

		const cloning = new ResponseCache();
		cloning.set('a', data, 10000, { clone: false });
		expect(cloning.get('a', { clone: false }).data).toBe(data);
		expect(cloning.get('a').data).not.toBe(data);
	});

	test('clear empties the cache', () => {
		const cache = new ResponseCache();
		cache.set('a', 1, 10000);
		cache.clear();
		expect(cache.size).toBe(0);
	});
});
