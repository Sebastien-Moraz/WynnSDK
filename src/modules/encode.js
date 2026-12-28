export const API_ORIGIN = 'https://api.wynncraft.com';
export const API_BASE = `${API_ORIGIN}/v3`;

/**
 * Encode a value to be used as a single URL path segment or query value.
 * Prevents path traversal ("../"), query injection ("?", "&") and fragment injection ("#").
 * @param value {string|number}
 * @param name {string} Parameter name used in error messages
 * @returns {string}
 */
export function enc(value, name = 'parameter') {
	if (typeof value === 'number' && Number.isFinite(value)) {
		return String(value);
	}
	if (typeof value !== 'string' || value.trim() === '') {
		throw new TypeError(`${name} must be a non-empty string`);
	}
	// encodeURIComponent leaves dots untouched, and URL parsers resolve these segments.
	if (value === '.' || value === '..') {
		throw new TypeError(`${name} must not be a relative path segment`);
	}
	// encodeURIComponent would throw an unhelpful URIError on lone surrogates.
	if (!value.isWellFormed()) {
		throw new TypeError(`${name} must be a well-formed string`);
	}
	return encodeURIComponent(value);
}

/**
 * Ensure a value belongs to an allowed list.
 * @template T
 * @param value {T}
 * @param allowed {T[]}
 * @param name {string}
 * @returns {T}
 */
export function oneOf(value, allowed, name = 'parameter') {
	if (!allowed.includes(value)) {
		throw new TypeError(`${name} must be one of: ${allowed.join(', ')}`);
	}
	return value;
}

/**
 * Ensure a value is an integer between min and max (inclusive).
 * Throws a TypeError in every case, like the other parameter validators.
 * @param value {number}
 * @param min {number}
 * @param max {number}
 * @param name {string}
 * @returns {number}
 */
export function intInRange(value, min, max, name = 'parameter') {
	if (!Number.isInteger(value) || value < min || value > max) {
		throw new TypeError(`${name} must be an integer between ${min} and ${max}`);
	}
	return value;
}
