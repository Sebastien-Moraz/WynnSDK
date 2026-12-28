import PlayerController from "./modules/PlayerController.js";
import GuildController from "./modules/GuildController.js";
import ItemController from "./modules/ItemController.js";
import LeaderboardController from "./modules/LeaderboardController.js";
import AbilityController from "./modules/AbilityController.js";
import AspectController from "./modules/AspectController.js";
import MapController from "./modules/MapController.js";
import QuestController from "./modules/QuestController.js";
import ApiCaller from "./modules/ApiCaller.js";
import ClassController from "./modules/ClassController.js";
import NewsController from "./modules/NewsController.js";
import OAuthController from "./modules/OAuthController.js";
import WynnApiError from "./modules/WynnApiError.js";
import { enc } from "./modules/encode.js";

export default class WynnSDK {
	/**
	 * @param tokenOrOptions {string|null|Object} Either the API token, or an options object.
	 * @param options {Object} Options (see ApiCaller): token, timeout, maxRetries, maxRetryDelay, clone, debug, fetch.
	 *   When both arguments are options objects they are merged, the second one taking precedence.
	 */
	constructor(tokenOrOptions = null, options = {}) {
		const opts = (tokenOrOptions !== null && typeof tokenOrOptions === 'object')
			? { ...tokenOrOptions, ...options }
			: { ...options, token: tokenOrOptions ?? options?.token };

		// Each SDK instance has its own token, cache and rate limiter.
		this.api = new ApiCaller(opts);
		this.player = new PlayerController(this.api);
		this.guild = new GuildController(this.api);
		this.item = new ItemController(this.api);
		this.leaderboard = new LeaderboardController(this.api);
		this.ability = new AbilityController(this.api);
		this.aspect = new AspectController(this.api);
		this.map = new MapController(this.api);
		this.quest = new QuestController(this.api);
		this.class = new ClassController(this.api);
		this.news = new NewsController(this.api);
		this.oauth = new OAuthController(this.api);
	}

	/**
	 * Make a global search
	 * @param query {string} The search query (e.g., "Idol", "Myiro", "Forgotten Library", etc.)
	 * @param [options] {Object} Search filters
	 * @param [options.only] {string[]} Categories to restrict the search to (e.g., ["guilds", "items"])
	 * @param [options.limited] {boolean} Value of the `limited` query parameter
	 * @returns {Promise<Object>} The search results
	 */
	async search(query, options = {}) {
		const prototype = options !== null && typeof options === 'object'
			? Object.getPrototypeOf(options)
			: undefined;
		if (prototype !== Object.prototype && prototype !== null) {
			throw new TypeError('options must be a plain object');
		}
		const { only, limited } = options;
		const params = [];
		if (only !== undefined) {
			if (!Array.isArray(only) || only.length === 0) {
				throw new TypeError('only must be a non-empty array of strings');
			}
			// The API expects a single comma-separated value: repeating `only=` drops categories.
			// Array.from also visits the holes of sparse arrays, unlike map.
			const categories = Array.from(only, (item) => {
				if (typeof item !== 'string') {
					throw new TypeError('only must be a non-empty array of strings');
				}
				return enc(item, 'only');
			});
			params.push(`only=${categories.join(',')}`);
		}
		if (limited !== undefined) {
			if (typeof limited !== 'boolean') {
				throw new TypeError('limited must be a boolean');
			}
			params.push(`limited=${limited}`);
		}
		const suffix = params.length > 0 ? `?${params.join('&')}` : '';
		return this.api.request(`${this.api.url}/search/${enc(query, 'query')}${suffix}`);
	}

	/** Remove every cached response of this instance. */
	clearCache() {
		this.api.clearCache();
	}
}

export { WynnSDK, WynnApiError };
