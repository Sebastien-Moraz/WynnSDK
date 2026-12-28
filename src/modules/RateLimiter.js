import { API_BASE } from "./encode.js";

export const BUCKETS = ['SHARED', 'PLAYER', 'GUILD', 'ITEMS', 'LEADERBOARDS', 'MAP', 'RESTRICTED'];
export const WINDOW_MS = 60000;
/** Longest delay supported by setTimeout (longer ones fire immediately). */
export const MAX_TIMER_MS = 2147483647;
const MAX_LIMIT = 10000;

// Other `/item/*` routes are not listed: the API counts them in the SHARED bucket.
const BUCKET_PATTERNS = [
	[/^\/player(?:[/?]|$)/, 'PLAYER'],
	[/^\/guild\//, 'GUILD'],
	[/^\/leaderboards\//, 'LEADERBOARDS'],
	[/^\/map\//, 'MAP'],
	[/^\/item\/recipe\//, 'ITEMS'],
	[/^\/oauth\/token(?:[/?]|$)/, 'RESTRICTED'],
];

/**
 * Wait for a delay, capped to what setTimeout supports.
 * @param ms {number}
 * @param signal {AbortSignal} Rejects with `signal.reason` when aborted
 * @returns {Promise<void>}
 */
export const sleep = (ms, signal) => new Promise((resolve, reject) => {
	if (signal?.aborted) {
		reject(signal.reason);
		return;
	}
	const onAbort = () => {
		clearTimeout(timer);
		reject(signal.reason);
	};
	const timer = setTimeout(() => {
		signal?.removeEventListener('abort', onAbort);
		resolve();
	}, Math.min(Math.ceil(ms), MAX_TIMER_MS));
	signal?.addEventListener('abort', onAbort, { once: true });
});

/** A limit below 1 would never free a slot, a huge one would block the event loop in sync(). */
const clampLimit = (limit) => Math.min(Math.max(1, Math.trunc(limit) || 1), MAX_LIMIT);

/**
 * Client-side sliding-window rate limiter, one window per Wynncraft API bucket,
 * kept in sync with the `ratelimit-*` response headers.
 * Times come from performance.now(), which is not affected by system clock changes.
 */
export default class RateLimiter {
	/**
	 * @param defaultLimit {number} Requests per minute allowed in each bucket
	 */
	constructor(defaultLimit) {
		this.limits = {};
		/** Start time of the requests of the current window, in ascending order. */
		this.timestamps = {};
		this.pausedUntil = {};
		for (const bucket of BUCKETS) {
			this.limits[bucket] = clampLimit(defaultLimit);
			this.timestamps[bucket] = [];
			this.pausedUntil[bucket] = -Infinity;
		}
	}

	/**
	 * Find the bucket of a request.
	 * @param target {string} Full URL, API path (relative to the API base URL) or bucket name
	 * @returns {string}
	 */
	static bucketFor(target) {
		if (BUCKETS.includes(target)) return target;
		const path = target.startsWith(API_BASE) ? target.slice(API_BASE.length) : target;
		const match = BUCKET_PATTERNS.find(([pattern]) => pattern.test(path));
		return match ? match[1] : 'SHARED';
	}

	#prune(bucket, now) {
		this.timestamps[bucket] = this.timestamps[bucket].filter(time => now - time < WINDOW_MS);
	}

	/**
	 * Wait until a request can be sent, then reserve its slot.
	 * @param target {string} Full URL, API path or bucket name
	 * @param signal {AbortSignal} Rejects with `signal.reason` when aborted
	 */
	async acquire(target, signal) {
		const bucket = RateLimiter.bucketFor(target);
		while (true) {
			signal?.throwIfAborted();
			const now = performance.now();
			const pause = this.pausedUntil[bucket] - now;
			if (pause > 0) {
				await sleep(pause, signal);
				continue;
			}
			this.#prune(bucket, now);
			if (this.timestamps[bucket].length < this.limits[bucket]) {
				this.timestamps[bucket].push(now);
				return;
			}
			const oldest = this.timestamps[bucket][0];
			await sleep(oldest === undefined ? WINDOW_MS : WINDOW_MS - (now - oldest) + 100, signal);
		}
	}

	/**
	 * Block every request of a bucket for some time.
	 * @param target {string} Full URL, API path or bucket name
	 * @param waitMs {number}
	 */
	pauseBucket(target, waitMs) {
		if (!(waitMs > 0)) return;
		const bucket = RateLimiter.bucketFor(target);
		this.pausedUntil[bucket] = Math.max(this.pausedUntil[bucket], performance.now() + waitMs);
	}

	/**
	 * Align the local state with the rate limit headers returned by the API.
	 * @param headers {{get(name: string): string|null}|undefined}
	 * @param fallback {string} Full URL, API path or bucket name, used when the API does not report a bucket
	 * @returns {boolean} Whether the headers were complete and valid
	 */
	sync(headers, fallback) {
		const bucket = headers?.get('ratelimit-bucket')?.toUpperCase() ?? RateLimiter.bucketFor(fallback);
		const remaining = Math.max(0, parseInt(headers?.get('ratelimit-remaining'), 10));
		const reset = parseInt(headers?.get('ratelimit-reset'), 10);
		const reportedLimit = parseInt(headers?.get('ratelimit-limit'), 10);

		if (!this.timestamps[bucket] || ![remaining, reset, reportedLimit].every(Number.isFinite)) {
			return false;
		}

		const limit = clampLimit(reportedLimit);
		this.limits[bucket] = limit;

		// Not a number of seconds within the window (e.g. an epoch): the usage cannot be located in time.
		if (reset < 0 || reset * 1000 > WINDOW_MS) {
			return false;
		}

		const now = performance.now();
		this.#prune(bucket, now);
		const gap = (limit - this.timestamps[bucket].length) - remaining;
		if (gap > 0) {
			// Other clients consumed requests: reserve them until the API window resets.
			const fakeTimestamp = now - (WINDOW_MS - reset * 1000);
			this.timestamps[bucket] = this.timestamps[bucket]
				.concat(new Array(gap).fill(fakeTimestamp))
				.sort((a, b) => a - b);
		}
		return true;
	}
}
