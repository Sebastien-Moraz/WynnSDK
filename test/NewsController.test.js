import NewsController from '../src/modules/NewsController.js';
import {beforeEach, describe, expect, jest, test} from '@jest/globals';


describe('NewsController', () => {
	let newsController;
	let mockApiCaller;

	beforeEach(() => {
		jest.clearAllMocks();
		mockApiCaller = {
			url: 'http://test-api.com',
			request: jest.fn()
		};
		newsController = new NewsController(mockApiCaller);
	});

	test('getNews should call API correctly', async () => {
		// GIVEN
		const mockResponse = [{ title: 'Test News', content: 'Test Content' }];
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await newsController.getNews();

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/latest-news'
		);
		expect(result).toEqual(mockResponse);
	});

	test('getNews should handle errors correctly', async () => {
		// GIVEN
		const mockError = new Error('Network error');
		mockApiCaller.request.mockRejectedValue(mockError);

		// WHEN
		await expect(newsController.getNews()).rejects.toThrow(
			mockError
		);

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/latest-news'
		);
	});

	const TYPES = ['blog', 'event', 'giveaway', 'article', 'poll'];
	const BAD_TYPES = ['news', '', 'BLOG', '../blog', undefined, null];
	const BAD_PAGES = [0, -1, 1.5, NaN, Infinity, '2', null];

	describe('getArticles', () => {
		test.each(TYPES)('should list %s articles, page 1 by default', async (type) => {
			mockApiCaller.request.mockResolvedValue({ results: [] });

			await expect(newsController.getArticles(type)).resolves.toEqual({ results: [] });

			expect(mockApiCaller.request).toHaveBeenCalledWith(
				`http://test-api.com/publisher/articles/list/${type}?page=1`
			);
		});

		test('should request the given page', async () => {
			await newsController.getArticles('blog', 3);

			expect(mockApiCaller.request).toHaveBeenCalledWith(
				'http://test-api.com/publisher/articles/list/blog?page=3'
			);
		});

		test.each(BAD_TYPES)('should reject article type %p', async (type) => {
			await expect(newsController.getArticles(type)).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});

		test.each(BAD_PAGES)('should reject page %p', async (page) => {
			await expect(newsController.getArticles('blog', page)).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});
	});

	describe('getArticle', () => {
		test.each([[42, '42'], ['abc', 'abc'], ['a/b?c#d', 'a%2Fb%3Fc%23d']])(
			'should fetch article %p with an encoded pk', async (pk, encoded) => {
				mockApiCaller.request.mockResolvedValue({ pk });

				await expect(newsController.getArticle('event', pk)).resolves.toEqual({ pk });

				expect(mockApiCaller.request).toHaveBeenCalledWith(
					`http://test-api.com/publisher/articles/fetch/event/${encoded}`
				);
			});

		test.each(BAD_TYPES)('should reject article type %p', async (type) => {
			await expect(newsController.getArticle(type, 1)).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});

		test.each([undefined, null, '', '  ', '.', '..', NaN])('should reject pk %p', async (pk) => {
			await expect(newsController.getArticle('blog', pk)).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});
	});

	describe('searchArticles', () => {
		test('should POST empty filters to page 1 by default', async () => {
			mockApiCaller.request.mockResolvedValue({ results: [] });

			await expect(newsController.searchArticles('poll')).resolves.toEqual({ results: [] });

			expect(mockApiCaller.request).toHaveBeenCalledWith(
				'http://test-api.com/publisher/articles/search/poll?page=1',
				{ body: {}, method: 'POST' }
			);
		});

		test.each([
			{ title: 'hello' },
			Object.assign(Object.create(null), { title: 'hello' })
		])('should POST the filters and page', async (filters) => {
			await newsController.searchArticles('giveaway', filters, 2);

			expect(mockApiCaller.request).toHaveBeenCalledWith(
				'http://test-api.com/publisher/articles/search/giveaway?page=2',
				{ body: filters, method: 'POST' }
			);
		});

		test.each(BAD_TYPES)('should reject article type %p', async (type) => {
			await expect(newsController.searchArticles(type)).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});

		test.each([null, 'title', 5, true, [], new Map(), new Date()])(
			'should reject filters %p', async (filters) => {
				await expect(newsController.searchArticles('blog', filters)).rejects.toThrow(TypeError);
				expect(mockApiCaller.request).not.toHaveBeenCalled();
			});

		test.each(BAD_PAGES)('should reject page %p', async (page) => {
			await expect(newsController.searchArticles('blog', {}, page)).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});
	});

	describe('getVideos', () => {
		test('should list videos', async () => {
			mockApiCaller.request.mockResolvedValue([{ title: 'Trailer' }]);

			await expect(newsController.getVideos()).resolves.toEqual([{ title: 'Trailer' }]);

			expect(mockApiCaller.request).toHaveBeenCalledWith(
				'http://test-api.com/publisher/videos/list'
			);
		});
	});
});
