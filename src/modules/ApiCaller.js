import WynnApiError from "./WynnApiError.js";
import ResponseCache from "./ResponseCache.js";
import RateLimiter, { MAX_TIMER_MS, WINDOW_MS, sleep } from "./RateLimiter.js";
import { API_BASE, API_ORIGIN } from "./encode.js";
import { cacheTtlFromHeaders, parseRetryAfter } from "./headers.js";
import { VERSION } from "../version.js";

export const API_URL = API_BASE;

/** Margin added to the delay requested by the API, plus a random jitter to spread retries. */
const RETRY_MARGIN_MS = 1000;
const RETRY_JITTER_MS = 250;

function parseToken(token) {
	if (token === null || token === undefined) return '';
	const trimmed = typeof token === 'string' ? token.trim() : null;
	// Never include the value in the message: errors end up in logs.
	if (trimmed === null || (trimmed !== '' && !/^[\x21-\x7e]+$/.test(trimmed))) {
		throw new TypeError('Invalid API token');
	}
	return trimmed;
}

function assertDelay(value, name) {
	if (typeof value !== 'number' || !(value > 0 && value <= MAX_TIMER_MS)) {
		throw new RangeError(`${name} must be a positive number of milliseconds, at most ${MAX_TIMER_MS}`);
	}
}

const isApiUrl = (url) => URL.canParse(url) && new URL(url).origin === API_ORIGIN;

/** Whether a request body is a plain object or an array, to be serialised as JSON. */
const isJsonValue = (body) => Array.isArray(body) || Object.prototype.toString.call(body) === '[object Object]';

/** Delay requested by a 429 response, in ms. */
function retryDelay(headers) {
	const retryAfter = parseRetryAfter(headers?.get('retry-after'));
	if (retryAfter !== null) return retryAfter;
	const reset = parseRetryAfter(headers?.get('ratelimit-reset'));
	return reset !== null && reset <= WINDOW_MS ? reset : WINDOW_MS;
}

/** Human-readable description of a JSON error body. */
function describeErrorBody(body) {
	const stringify = (value) => typeof value === 'string' ? value : JSON.stringify(value);
	const parts = [body?.Error ?? body?.error, body?.detail]
		.filter(part => part !== undefined && part !== null && part !== '')
		.map(stringify);
	return parts.length > 0 ? [...new Set(parts)].join(': ') : stringify(body);
}

/**
 * HTTP client for the Wynncraft API: authentication, caching, rate limiting,
 * retries on 429, timeouts and error normalisation.
 */
export default class ApiCaller {
	/** Private, so that logging or serialising the instance never leaks it. */
	#token;
	/** Incremented by clearCache(), so that older responses are not cached afterwards. */
	#cacheGeneration = 0;
	/** @type {WeakMap<Promise<any>, {controller: AbortController, waiters: number}>} */
	#shared = new WeakMap();

	/**
	 * @param options {Object}
	 * @param options.token {string|null} Wynncraft API token
	 * @param options.timeout {number} Request timeout in ms (default 15000)
	 * @param options.maxRetries {number} Max retries on HTTP 429 (default 3)
	 * @param options.maxRetryDelay {number} Fail instead of retrying when the API asks to wait longer, in ms (default 120000)
	 * @param options.clone {boolean} Return deep copies, isolated from the cache and other callers (default true)
	 * @param options.debug {boolean} Log each request with console.debug (default false)
	 * @param options.fetch {Function} Custom fetch implementation (default globalThis.fetch)
	 */
	constructor({
		token = null,
		timeout = 15000,
		maxRetries = 3,
		maxRetryDelay = 120000,
		clone = true,
		debug = false,
		fetch = globalThis.fetch,
	} = {}) {
		if (typeof fetch !== 'function') {
			throw new Error('No fetch implementation available. WynnSDK requires Node.js >= 22.');
		}
		this.#token = parseToken(token);
		assertDelay(timeout, 'timeout');
		assertDelay(maxRetryDelay, 'maxRetryDelay');
		if (!Number.isInteger(maxRetries) || maxRetries < 0) {
			throw new RangeError('maxRetries must be a non-negative integer');
		}
		if (typeof clone !== 'boolean') {
			throw new TypeError('clone must be a boolean');
		}
		this.url = API_URL;
		this.timeout = timeout;
		this.maxRetries = maxRetries;
		this.maxRetryDelay = maxRetryDelay;
		this.clone = clone;
		this.debug = debug;
		this.fetch = fetch;
		this.headers = {
			'Accept': 'application/json',
			'User-Agent': 'WynnSDK/' + VERSION,
		};
		this.rateLimiter = new RateLimiter(this.#token ? 120 : 50);
		this.cache = new ResponseCache({ clone });
		/** @type {Map<string, Promise<any>>} */
		this.inFlight = new Map();
	}

	/** Remove every cached response. Responses still in flight will not be cached. */
	clearCache() {
		this.#cacheGeneration++;
		this.cache.clear();
		this.inFlight.clear();
	}

	/**
	 * Perform a request with rate limiting and retries. GET requests are also cached and deduplicated.
	 * @param url {string}
	 * @param options {Object}
	 * @param options.method {string} HTTP method (default GET)
	 * @param options.body {any} Request body. Plain objects and arrays are sent as JSON, URLSearchParams form-encoded
	 * @param options.cacheTime {number} Overrides the Cache-Control TTL, in seconds (0: do not store the response)
	 * @param options.clone {boolean} Overrides the instance `clone` option
	 * @param options.auth {boolean} Send the API token, if any (default true)
	 * @param options.signal {AbortSignal} Cancels the request: it then rejects with `signal.reason`
	 * @returns {Promise<any>}
	 */
	async request(url, options = {}) {
		const { body, cacheTime, signal, auth = true } = options;
		const method = (options.method ?? 'GET').toUpperCase();
		const clone = options.clone ?? this.clone;
		signal?.throwIfAborted();

		if (method !== 'GET') {
			return (await this.#fetchWithRetry(url, { method, body, signal, auth })).data;
		}

		const cached = this.cache.get(url, { clone });
		if (cached.hit) {
			return cached.data;
		}
		const pending = this.inFlight.get(url) ?? this.#startShared(url, { method, body, cacheTime, clone, auth });
		const data = await this.#join(url, pending, signal);
		return clone ? structuredClone(data) : data;
	}

	/** Start a GET request that several callers can wait for. */
	#startShared(url, { method, body, cacheTime, clone, auth }) {
		const generation = this.#cacheGeneration;
		const controller = new AbortController();
		const promise = this.#fetchWithRetry(url, { method, body, signal: controller.signal, auth })
			.then(({ data, headers }) => {
				if (generation === this.#cacheGeneration) {
					this.cache.set(url, data, (cacheTime ?? cacheTtlFromHeaders(headers)) * 1000, { clone });
				}
				return data;
			})
			.finally(() => this.#forget(url, promise));
		this.inFlight.set(url, promise);
		this.#shared.set(promise, { controller, waiters: 0 });
		return promise;
	}

	#forget(url, promise) {
		if (this.inFlight.get(url) === promise) {
			this.inFlight.delete(url);
		}
	}

	/**
	 * Wait for a shared request. Aborting `signal` only detaches this caller:
	 * the request itself is cancelled once every caller has aborted.
	 */
	#join(url, promise, signal) {
		const shared = this.#shared.get(promise);
		shared.waiters++;
		if (!signal) return promise;

		return new Promise((resolve, reject) => {
			const onAbort = () => {
				if (--shared.waiters === 0) {
					// New callers must not join a cancelled request.
					this.#forget(url, promise);
					shared.controller.abort(signal.reason);
				}
				reject(signal.reason);
			};
			const settle = (callback) => (value) => {
				signal.removeEventListener('abort', onAbort);
				callback(value);
			};
			signal.addEventListener('abort', onAbort, { once: true });
			promise.then(settle(resolve), settle(reject));
		});
	}

	async #fetchWithRetry(url, { method, body, signal, auth }) {
		for (let attempt = 0; ; attempt++) {
			await this.rateLimiter.acquire(url, signal);
			const { response, readText } = await this.#send(url, { method, body, signal, auth });
			this.rateLimiter.sync(response.headers, url);

			if (response.status !== 429) {
				return { data: this.#parse(url, response, await readText()), headers: response.headers };
			}

			const waitMs = retryDelay(response.headers);
			const tooLong = waitMs > this.maxRetryDelay;
			if (!tooLong) {
				// Retry-After may be stricter than ratelimit-*: hold back the other requests too.
				this.rateLimiter.pauseBucket(url, waitMs);
			}
			if (tooLong || attempt >= this.maxRetries) {
				const message = tooLong
					? `Rate limited (429): the API asks to wait ${waitMs}ms, more than maxRetryDelay (${this.maxRetryDelay}ms)`
					: `Rate limited (429) after ${attempt + 1} attempts`;
				throw new WynnApiError(message, { url, status: 429, body: this.#parseErrorBody(await readText()) });
			}
			// Release the connection: this body will not be read.
			response.body?.cancel?.()?.catch?.(() => {});
			await sleep(waitMs + RETRY_MARGIN_MS + Math.random() * RETRY_JITTER_MS, signal);
		}
	}

	/**
	 * Send one request. The timeout also covers `readText()`, which reads the response body.
	 * @returns {Promise<{response: Response, readText: () => Promise<string>}>}
	 */
	async #send(url, { method, body, signal, auth }) {
		const timeoutSignal = AbortSignal.timeout(Math.ceil(this.timeout));
		const guard = async (operation) => {
			try {
				return await operation();
			} catch (e) {
				// Cancelled by the caller: not an API failure.
				if (signal?.aborted) throw signal.reason;
				const reason = e?.name === 'TimeoutError'
					? `Request timed out after ${this.timeout}ms`
					: `Network error: ${e?.message ?? e}`;
				throw new WynnApiError(reason, { url, cause: e });
			}
		};

		const headers = { ...this.headers };
		if (auth && this.#token && isApiUrl(url)) {
			headers['Authorization'] = `Bearer ${this.#token}`;
		}
		const init = {
			method,
			headers,
			signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal,
		};
		if (body !== undefined && body !== null) {
			if (body instanceof URLSearchParams) {
				init.body = body.toString();
				headers['Content-Type'] = 'application/x-www-form-urlencoded';
			} else {
				const isJson = isJsonValue(body);
				init.body = isJson ? JSON.stringify(body) : body;
				if (isJson || typeof body === 'string') {
					headers['Content-Type'] = 'application/json';
				}
			}
		}

		const response = await guard(() => this.fetch(url, init));
		if (this.debug) {
			console.debug('[WynnSDK]', response.status, url,
				'remaining:', response.headers?.get('ratelimit-remaining'),
				'reset:', response.headers?.get('ratelimit-reset'));
		}
		return { response, readText: () => guard(() => response.text()) };
	}

	/** @returns {any} The JSON error body, or null when it is not JSON */
	#parseErrorBody(text) {
		try {
			return JSON.parse(text);
		} catch {
			return null;
		}
	}

	#parse(url, response, text) {
		if (!response.ok) {
			const body = this.#parseErrorBody(text);
			const message = body === null ? 'Non-JSON error response' : describeErrorBody(body);
			const status = [response.status, response.statusText].filter(Boolean).join(' ');
			throw new WynnApiError(`${status}: ${message}`, { url, status: response.status, body });
		}
		if (response.status === 204) return null;

		try {
			return JSON.parse(text);
		} catch (e) {
			throw new WynnApiError(`${response.status}: Invalid JSON response`, { url, status: response.status, cause: e });
		}
	}
}
