import BaseController from "./BaseController.js";

export default class MapController extends BaseController {
	/**
	 * Get all map location markers
	 * @returns {Promise<Object[]>} The list of all map location markers
	 */
	async getMapMarkers() {
		return this.get(`/map/locations/markers`);
	}

	/**
	 * Get the world events
	 * @returns {Promise<Object>} The world events data
	 */
	async getWorldEvents() {
		return this.get(`/map/world-events`);
	}

	/**
	 * Get the camps (the API does not allow query params on this endpoint)
	 * @returns {Promise<Object>} The camps data
	 */
	async getCamps() {
		return this.get(`/map/camps`);
	}

	/**
	 * Get the raids
	 * @param {number|null} [level=null] - Optional level filter (positive integer)
	 * @returns {Promise<Object>} The raids data
	 * @throws {TypeError} If level is not a positive integer
	 */
	async getRaids(level = null) {
		return this.#getWithLevel(`/map/raids`, level);
	}

	/**
	 * Get the loot pools
	 * @param {number|null} [level=null] - Optional level filter (positive integer)
	 * @returns {Promise<Object>} The loot pools data
	 * @throws {TypeError} If level is not a positive integer
	 */
	async getLootPools(level = null) {
		return this.#getWithLevel(`/map/loot-pools`, level);
	}

	/**
	 * Get the gathering nodes
	 * @returns {Promise<Object>} The gathering nodes data
	 */
	async getGatheringNodes() {
		return this.get(`/map/gathering-nodes`);
	}

	/**
	 * Get the time trials
	 * @returns {Promise<Object>} The time trials data
	 */
	async getTimeTrials() {
		return this.get(`/map/time-trials`);
	}

	#getWithLevel(path, level) {
		if (level === null || level === undefined) {
			return this.get(path);
		}
		if (!Number.isInteger(level) || level < 1) {
			throw new TypeError('level must be a positive integer');
		}
		return this.get(`${path}?level=${level}`);
	}
}
