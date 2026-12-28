import BaseController from "./BaseController.js";
import { enc, intInRange, oneOf } from "./encode.js";

const ARTICLE_TYPES = ['blog', 'event', 'giveaway', 'article', 'poll'];

function checkPage(page) {
	return intInRange(page, 1, Number.MAX_SAFE_INTEGER, 'page');
}

export default class NewsController extends BaseController {
	/**
	 * Get the latest news
	 *
	 * This is the legacy news endpoint; see getArticles() for the Publisher API.
	 * @returns {Promise<Object[]>} The list of latest news
	 */
	async getNews() {
		return this.get(`/latest-news`);
	}

	/**
	 * List the Publisher articles of a given type
	 * @param articleType {'blog'|'event'|'giveaway'|'article'|'poll'}
	 * @param page {number} Page number, starting at 1
	 * @returns {Promise<Object>} A page of articles
	 */
	async getArticles(articleType, page = 1) {
		oneOf(articleType, ARTICLE_TYPES, 'articleType');
		checkPage(page);
		return this.get(`/publisher/articles/list/${articleType}?page=${page}`);
	}

	/**
	 * Get a single Publisher article
	 * @param articleType {'blog'|'event'|'giveaway'|'article'|'poll'}
	 * @param pk {string|number} Primary key of the article
	 * @returns {Promise<Object>} The article
	 */
	async getArticle(articleType, pk) {
		oneOf(articleType, ARTICLE_TYPES, 'articleType');
		return this.get(`/publisher/articles/fetch/${articleType}/${enc(pk, 'pk')}`);
	}

	/**
	 * Search the Publisher articles of a given type
	 * @param articleType {'blog'|'event'|'giveaway'|'article'|'poll'}
	 * @param filters {Object} Search filters, sent as the request body
	 * @param page {number} Page number, starting at 1
	 * @returns {Promise<Object>} A page of matching articles
	 */
	async searchArticles(articleType, filters = {}, page = 1) {
		oneOf(articleType, ARTICLE_TYPES, 'articleType');
		const proto = filters === null || typeof filters !== 'object' ? undefined : Object.getPrototypeOf(filters);
		if (proto !== Object.prototype && proto !== null) {
			throw new TypeError('filters must be a plain object');
		}
		checkPage(page);
		return this.post(`/publisher/articles/search/${articleType}?page=${page}`, { body: filters });
	}

	/**
	 * List the Publisher videos
	 * @returns {Promise<Object>} The list of videos
	 */
	async getVideos() {
		return this.get(`/publisher/videos/list`);
	}
}
