import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { cacheTtlFromHeaders, parseMaxAge, parseRetryAfter } from '../src/modules/headers.js';

const headers = (obj) => ({ get: (name) => obj[name.toLowerCase()] ?? null });

describe('headers helpers', () => {
	afterEach(() => jest.useRealTimers());

	test('parseMaxAge', () => {
		expect(parseMaxAge('max-age=60')).toBe(60);
		expect(parseMaxAge('public, max-age=300')).toBe(300);
		expect(parseMaxAge('s-maxage=10, max-age=60')).toBe(60);
		expect(parseMaxAge('no-store')).toBe(0);
		expect(parseMaxAge(null)).toBe(0);
	});

	test('parseRetryAfter', () => {
		expect(parseRetryAfter('5')).toBe(5000);
		expect(parseRetryAfter(null)).toBeNull();
		expect(parseRetryAfter('garbage')).toBeNull();
		expect(parseRetryAfter(undefined)).toBeNull();
		expect(parseRetryAfter('0')).toBe(0);
		expect(parseRetryAfter(' 1.5 ')).toBe(1500);
	});

	test('parseRetryAfter accepts HTTP dates', () => {
		jest.useFakeTimers({ now: Date.UTC(2026, 0, 1) });
		expect(parseRetryAfter('Thu, 01 Jan 2026 00:00:30 GMT')).toBe(30000);
		expect(parseRetryAfter('Wed, 31 Dec 2025 23:59:30 GMT')).toBe(0);
	});

	test.each(['', '   ', '-5', '+5', '- 5', '-1.5', '1.2.3', '.'])('parseRetryAfter rejects %j', (value) => {
		expect(parseRetryAfter(value)).toBeNull();
	});

	test.each(['-10', '10abc', '1.5', '', 'garbage'])('cacheTtlFromHeaders ignores an invalid Age %j', (age) => {
		expect(cacheTtlFromHeaders(headers({ 'cache-control': 'max-age=60', age }))).toBe(60);
	});

	test('cacheTtlFromHeaders subtracts Age from max-age', () => {
		expect(cacheTtlFromHeaders(headers({ 'cache-control': 'max-age=60' }))).toBe(60);
		expect(cacheTtlFromHeaders(headers({ 'cache-control': 'max-age=60', 'age': '10' }))).toBe(50);
		expect(cacheTtlFromHeaders(headers({ 'cache-control': 'max-age=60', 'age': '120' }))).toBe(-60);
		expect(cacheTtlFromHeaders(headers({}))).toBe(0);
		expect(cacheTtlFromHeaders(undefined)).toBe(0);
	});
});
