import BaseController from "./BaseController.js";
import { enc } from "./encode.js";

function assertPage(page) {
	if (!Number.isInteger(page) || page < 1) {
		throw new TypeError('page must be a positive integer');
	}
}

function assertFlag(value, name) {
	if (value !== undefined && typeof value !== 'boolean') {
		throw new TypeError(`${name} must be a boolean`);
	}
}

function assertFilters(filters) {
	const proto = typeof filters === 'object' && filters !== null ? Object.getPrototypeOf(filters) : undefined;
	if (proto !== Object.prototype && proto !== null) {
		throw new TypeError('filters must be a plain object');
	}
}

export default class ItemController extends BaseController {
	/**
	 * Get the list of items by page
	 * @param page {number} The page number to get (starts at 1)
	 * @returns {Promise<Object>} A page of items (`results`) with pagination info (`controller`)
	 */
	async getItemList(page = 1) {
		assertPage(page);
		return this.get(`/item/database?page=${page}`);
	}

	/**
	 * Get full list of items
	 * @returns {Promise<Object[]>} The full list of items
	 */
	async getItemFullList() {
		return this.get(`/item/database?fullResult`);
	}

	/**
	 * Search items by name
	 * @param query {string} The name of the item
	 * @returns {Promise<Object[]>} The matching items
	 */
	async searchItem(query) {
		return this.get(`/item/search/${enc(query, 'query')}`);
	}

	/**
	 * Get all possible item metadata
	 * @param options {{static?: boolean}} [options] `static`: request the static metadata
	 * @returns {Promise<Object>} The item metadata
	 */
	async getItemMetadata(options = {}) {
		assertFlag(options?.static, 'static');
		return this.get(options?.static ? '/item/metadata?static' : '/item/metadata');
	}

	/**
	 * Search items with advanced filters
	 * @param filters {Object} The search filters, sent as the JSON body
	 * @param options {{page?: number, fullResult?: boolean}} [options] `page` (starts at 1) is ignored when `fullResult` is true
	 * @returns {Promise<Object|Object[]>} A page of matching items, or all of them with `fullResult`
	 */
	async searchItems(filters = {}, options = {}) {
		return this.#search('/item/search', 'fullResult', filters, options);
	}

	/**
	 * Get the list of recipes by page
	 * @param page {number} The page number to get (starts at 1)
	 * @returns {Promise<Object>} A page of recipes (`results`) with pagination info (`controller`)
	 */
	async getRecipeList(page = 1) {
		assertPage(page);
		return this.get(`/item/recipe/database?page=${page}`);
	}

	/**
	 * Get full list of recipes
	 * @returns {Promise<Object[]>} The full list of recipes
	 */
	async getRecipeFullList() {
		// Recipe endpoints use snake_case, unlike item endpoints.
		return this.get('/item/recipe/database?full_result');
	}

	/**
	 * Search recipes with advanced filters
	 * @param filters {Object} The search filters, sent as the JSON body
	 * @param options {{page?: number, fullResult?: boolean}} [options] `page` (starts at 1) is ignored when `fullResult` is true
	 * @returns {Promise<Object|Object[]>} A page of matching recipes, or all of them with `fullResult`
	 */
	async searchRecipes(filters = {}, options = {}) {
		return this.#search('/item/recipe/search', 'full_result', filters, options);
	}

	/**
	 * Get all item sets
	 * @returns {Promise<Object>} The item sets
	 */
	async getItemSets() {
		return this.get('/item/sets');
	}

	#search(path, fullResultParam, filters, options) {
		assertFilters(filters);
		assertFlag(options?.fullResult, 'fullResult');
		if (options?.fullResult) {
			return this.post(`${path}?${fullResultParam}`, { body: filters });
		}
		const page = options?.page ?? 1;
		assertPage(page);
		return this.post(`${path}?page=${page}`, { body: filters });
	}
}
