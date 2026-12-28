import WynnSDK, { WynnSDK as NamedWynnSDK, WynnApiError } from '../src/index.js';
import ApiCaller from '../src/modules/ApiCaller.js';
import OAuthController from '../src/modules/OAuthController.js';
import { readFileSync } from 'node:fs';
import { inspect } from 'node:util';
import { VERSION } from '../src/version.js';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';

describe('WynnSDK', () => {
	let wynnSDK;

	beforeEach(() => {
		wynnSDK = new WynnSDK();
		wynnSDK.api.request = jest.fn();
	});

	test('exports', () => {
		expect(NamedWynnSDK).toBe(WynnSDK);
		expect(new WynnApiError('x', { status: 500 })).toBeInstanceOf(Error);
	});

	test('controllers share the instance ApiCaller', () => {
		expect(wynnSDK.api).toBeInstanceOf(ApiCaller);
		expect(wynnSDK.player.api).toBe(wynnSDK.api);
		expect(wynnSDK.news.api).toBe(wynnSDK.api);
	});

	test('exposes the OAuth controller', () => {
		expect(wynnSDK.oauth).toBeInstanceOf(OAuthController);
		expect(wynnSDK.oauth.api).toBe(wynnSDK.api);
	});

	/** Authorization header sent by an SDK built with the given arguments. */
	const authorizationOf = async (first, options) => {
		const fetch = jest.fn(async () => new Response('{}'));
		const sdk = first !== null && typeof first === 'object'
			? new WynnSDK({ ...first, fetch }, options)
			: new WynnSDK(first, { ...options, fetch });
		await sdk.search('x');
		return fetch.mock.calls[0][1].headers.Authorization;
	};

	test('each instance has its own token and cache', async () => {
		expect(new WynnSDK('secret').api).not.toBe(new WynnSDK().api);
		expect(await authorizationOf('secret')).toBe('Bearer secret');
		expect(await authorizationOf()).toBeUndefined();
	});

	test('accepts an options object or a token + options', async () => {
		const a = new WynnSDK({ token: 'tok', timeout: 1234, debug: true });
		expect(a.api.timeout).toBe(1234);
		expect(a.api.debug).toBe(true);
		expect(await authorizationOf({ token: 'tok' })).toBe('Bearer tok');

		expect(new WynnSDK('tok2', { maxRetries: 7 }).api.maxRetries).toBe(7);
		expect(await authorizationOf('tok2', { maxRetries: 7 })).toBe('Bearer tok2');
	});

	test('does not ignore options given after an options object or a null token', async () => {
		const { api } = new WynnSDK({ timeout: 1234, maxRetries: 1 }, { maxRetries: 7 });
		expect(api.timeout).toBe(1234);
		expect(api.maxRetries).toBe(7);
		expect(new WynnSDK({ timeout: 1234 }, null).api.timeout).toBe(1234);
		expect(await authorizationOf({}, { token: 'tok' })).toBe('Bearer tok');
		expect(await authorizationOf(null, { token: 'tok' })).toBe('Bearer tok');
	});

	test('never exposes the token when logged or serialised', () => {
		const sdk = new WynnSDK('s3cret');
		expect(JSON.stringify(sdk)).not.toContain('s3cret');
		expect(inspect(sdk, { depth: null, showHidden: true })).not.toContain('s3cret');

		const log = jest.spyOn(console, 'log').mockImplementation(() => {});
		console.log(sdk);
		expect(inspect(log.mock.calls, { depth: null })).not.toContain('s3cret');
		log.mockRestore();
	});

	test('does not pollute globalThis', () => {
		expect(globalThis.sleep).toBeUndefined();
	});

	test('search encodes the query', async () => {
		const mockResponse = { results: ['test1', 'test2'] };
		wynnSDK.api.request.mockResolvedValue(mockResponse);

		const result = await wynnSDK.search('test query/../x?y#z');

		expect(wynnSDK.api.request).toHaveBeenCalledWith(
			'https://api.wynncraft.com/v3/search/test%20query%2F..%2Fx%3Fy%23z'
		);
		expect(result).toEqual(mockResponse);
	});

	test.each([
		['no options', undefined, ''],
		['empty options', {}, ''],
		['a null-prototype object', Object.create(null), ''],
		['undefined filters', { only: undefined, limited: undefined }, ''],
		['only', { only: ['guilds', 'items'] }, '?only=guilds,items'],
		['encoded only', { only: ['a,b&c'] }, '?only=a%2Cb%26c'],
		['limited true', { limited: true }, '?limited=true'],
		['limited false', { limited: false }, '?limited=false'],
		['only and limited', { only: ['articles'], limited: true }, '?only=articles&limited=true'],
	])('search with %s', async (_, options, queryString) => {
		await wynnSDK.search('Idol', options);
		expect(wynnSDK.api.request).toHaveBeenCalledWith(
			`https://api.wynncraft.com/v3/search/Idol${queryString}`
		);
	});

	test.each([
		null,
		'only',
		1,
		true,
		[],
		new Map(),
		{ only: null },
		{ only: 'guilds' },
		{ only: [] },
		{ only: [''] },
		{ only: ['  '] },
		{ only: ['guilds', 1] },
		{ only: ['guilds', null] },
		{ only: new Array(1) },
		{ only: ['..'] },
		{ limited: null },
		{ limited: 'true' },
		{ limited: 0 },
	])('search rejects invalid options %p', async (options) => {
		await expect(wynnSDK.search('Idol', options)).rejects.toThrow(TypeError);
		expect(wynnSDK.api.request).not.toHaveBeenCalled();
	});

	test('search rejects invalid queries', async () => {
		await expect(wynnSDK.search('')).rejects.toThrow(TypeError);
		await expect(wynnSDK.search('..')).rejects.toThrow(TypeError);
		expect(wynnSDK.api.request).not.toHaveBeenCalled();
	});

	test('search propagates errors', async () => {
		const mockError = new Error('Network error');
		wynnSDK.api.request.mockRejectedValue(mockError);
		await expect(wynnSDK.search('test')).rejects.toThrow(mockError);
	});

	test('clearCache clears the instance cache', () => {
		wynnSDK.api.cache.set('x', 1, 10000);
		wynnSDK.clearCache();
		expect(wynnSDK.api.cache.size).toBe(0);
	});

	test('VERSION matches package.json', () => {
		const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
		expect(VERSION).toBe(pkg.version);
	});
});
