import { describe, expect, test } from '@jest/globals';
import WynnApiError from '../src/modules/WynnApiError.js';

describe('WynnApiError', () => {
	test('exposes the details of the failure', () => {
		const cause = new Error('socket');
		const error = new WynnApiError('Boom', { url: 'http://x', status: 500, body: { a: 1 }, cause });
		expect(error).toBeInstanceOf(Error);
		expect(error).toMatchObject({ name: 'WynnApiError', message: 'Boom', url: 'http://x', status: 500, body: { a: 1 } });
		expect(error.cause).toBe(cause);
	});

	test('defaults to null details and no cause', () => {
		const error = new WynnApiError('Boom');
		expect(error).toMatchObject({ url: null, status: null, body: null });
		expect('cause' in error).toBe(false);
	});
});
