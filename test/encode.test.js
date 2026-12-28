import { describe, expect, test } from '@jest/globals';
import { enc, intInRange, oneOf } from '../src/modules/encode.js';

describe('enc', () => {
	test('encodes path separators, queries and fragments', () => {
		expect(enc('../a?b&c#d e')).toBe('..%2Fa%3Fb%26c%23d%20e');
		expect(enc('%2e%2e')).toBe('%252e%252e');
		expect(enc('a.b')).toBe('a.b');
		expect(enc('...')).toBe('...');
		expect(enc('\u{1F600}')).toBe('%F0%9F%98%80');
	});

	test('accepts finite numbers', () => {
		expect(enc(12)).toBe('12');
		expect(() => enc(NaN)).toThrow(TypeError);
		expect(() => enc(Infinity)).toThrow(TypeError);
	});

	test.each(['', '  ', null, undefined, {}, ['a']])('rejects %p', (value) => {
		expect(() => enc(value, 'query')).toThrow(new TypeError('query must be a non-empty string'));
	});

	test.each(['.', '..'])('rejects the relative path segment %p', (value) => {
		expect(() => enc(value, 'query')).toThrow(new TypeError('query must not be a relative path segment'));
	});

	test.each(['\ud800', 'a\udc00b'])('rejects lone surrogates (%j)', (value) => {
		expect(() => enc(value, 'query')).toThrow(new TypeError('query must be a well-formed string'));
	});
});

describe('oneOf', () => {
	test('returns allowed values and rejects the others', () => {
		expect(oneOf('a', ['a', 'b'])).toBe('a');
		expect(() => oneOf('c', ['a', 'b'], 'letter')).toThrow(new TypeError('letter must be one of: a, b'));
	});
});

describe('intInRange', () => {
	test('returns integers within the inclusive range', () => {
		expect(intInRange(1, 1, 1000)).toBe(1);
		expect(intInRange(1000, 1, 1000)).toBe(1000);
	});

	test.each([0, 1001, 1.5, NaN, Infinity, '10', null, undefined])('rejects %p', (value) => {
		expect(() => intInRange(value, 1, 1000, 'limit'))
			.toThrow(new TypeError('limit must be an integer between 1 and 1000'));
	});
});
