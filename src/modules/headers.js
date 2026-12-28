/**
 * Parse a Retry-After header (delta-seconds or HTTP-date) into milliseconds.
 * @param value {string|null|undefined}
 * @returns {number|null}
 */
export function parseRetryAfter(value) {
	const text = String(value ?? '').trim();
	if (text === '') return null;
	if (/^\d+(\.\d+)?$/.test(text)) return Number(text) * 1000;
	// Date.parse accepts strings such as "-5": only let real dates through.
	if (/^[+-]|^[\d.]+$/.test(text)) return null;
	const date = Date.parse(text);
	return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

/**
 * Extract max-age (in seconds) from a Cache-Control header.
 * @param value {string|null|undefined}
 * @returns {number}
 */
export function parseMaxAge(value) {
	if (!value) return 0;
	if (/no-store|no-cache/i.test(value)) return 0;
	const match = /(?:^|[,\s])max-age=(\d+)/i.exec(value);
	return match ? parseInt(match[1], 10) : 0;
}

/**
 * Compute how long (in seconds) a response may be cached, from Cache-Control and Age.
 * @param headers {{get(name: string): string|null}|undefined}
 * @returns {number}
 */
export function cacheTtlFromHeaders(headers) {
	const maxAge = parseMaxAge(headers?.get('cache-control'));
	const age = String(headers?.get('age') ?? '').trim();
	return /^\d+$/.test(age) ? maxAge - Number(age) : maxAge;
}
