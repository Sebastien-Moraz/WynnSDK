const DEFAULT_MAX_ENTRIES = 500;

/**
 * In-memory TTL cache. By default values are deep-copied on write and on read,
 * so callers cannot mutate cached data.
 */
export default class ResponseCache {
	/**
	 * @param options {{maxEntries?: number, clone?: boolean}}
	 */
	constructor({ maxEntries = DEFAULT_MAX_ENTRIES, clone = true } = {}) {
		this.maxEntries = maxEntries;
		this.clone = clone;
		/** @type {Map<string, {data: any, expires: number}>} */
		this.entries = new Map();
	}

	get size() {
		return this.entries.size;
	}

	/** Return the entry when present and fresh; drop it when expired. */
	#fresh(key) {
		const entry = this.entries.get(key);
		if (entry && entry.expires <= Date.now()) {
			this.entries.delete(key);
			return undefined;
		}
		return entry;
	}

	/**
	 * @param key {string}
	 * @param options {{clone?: boolean}} clone overrides the instance default
	 * @returns {{hit: boolean, data?: any}} The cached value when present and fresh
	 */
	get(key, { clone } = {}) {
		const entry = this.#fresh(key);
		if (!entry) return { hit: false };
		return { hit: true, data: (clone ?? this.clone) ? structuredClone(entry.data) : entry.data };
	}

	/**
	 * @param key {string}
	 * @param data {any}
	 * @param ttlMs {number} Time to live in milliseconds. Nothing is stored when ttl <= 0
	 * @param options {{clone?: boolean}} clone overrides the instance default
	 */
	set(key, data, ttlMs, { clone } = {}) {
		if (!(ttlMs > 0) || !(this.maxEntries >= 1)) return;
		const stored = (clone ?? this.clone) ? structuredClone(data) : data;
		// Delete first, so that a refreshed key becomes the most recent one.
		this.entries.delete(key);
		if (this.entries.size >= this.maxEntries) this.#evict();
		this.entries.set(key, { data: stored, expires: Date.now() + ttlMs });
	}

	/** @returns {boolean} Whether a fresh value is cached */
	has(key) {
		return this.#fresh(key) !== undefined;
	}

	clear() {
		this.entries.clear();
	}

	/** Remove expired entries. */
	sweep() {
		const now = Date.now();
		for (const [key, entry] of this.entries) {
			if (entry.expires <= now) this.entries.delete(key);
		}
	}

	/** Make room for one entry: remove expired entries, then the oldest ones. */
	#evict() {
		this.sweep();
		for (const key of this.entries.keys()) {
			if (this.entries.size < this.maxEntries) break;
			this.entries.delete(key);
		}
	}
}
