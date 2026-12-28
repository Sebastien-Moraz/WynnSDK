import MapController from "../src/modules/MapController.js";
import {beforeEach, describe, expect, jest, test} from '@jest/globals';


describe('MapController', () => {
	let mapController;
	let mockApiCaller;

	beforeEach(() => {
		jest.clearAllMocks();
		mockApiCaller = {
			url: 'http://test-api.com',
			request: jest.fn()
		};
		mapController = new MapController(mockApiCaller);
	});

	test('getMapMarkers should call API correctly', async () => {
		// GIVEN
		const mockResponse = {data: 'test data'};
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await mapController.getMapMarkers();

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/map/locations/markers'
		);
		expect(result).toEqual(mockResponse);
	});

	test('getMapMarkers should handle errors correctly', async () => {
		// GIVEN
		const mockError = new Error('Network error');
		mockApiCaller.request.mockRejectedValue(mockError);

		// WHEN
		await expect(mapController.getMapMarkers()).rejects.toThrow(
			mockError
		);

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/map/locations/markers'
		);
	});

	test.each([
		['getWorldEvents', '/map/world-events'],
		['getCamps', '/map/camps'],
		['getRaids', '/map/raids'],
		['getLootPools', '/map/loot-pools'],
		['getGatheringNodes', '/map/gathering-nodes'],
		['getTimeTrials', '/map/time-trials']
	])('%s should call API correctly', async (method, path) => {
		const mockResponse = {data: 'test data'};
		mockApiCaller.request.mockResolvedValue(mockResponse);

		const result = await mapController[method]();

		expect(mockApiCaller.request).toHaveBeenCalledWith(`http://test-api.com${path}`);
		expect(result).toEqual(mockResponse);
	});

	test.each([
		'getWorldEvents',
		'getCamps',
		'getRaids',
		'getLootPools',
		'getGatheringNodes',
		'getTimeTrials'
	])('%s should propagate errors', async (method) => {
		const mockError = new Error('Network error');
		mockApiCaller.request.mockRejectedValue(mockError);

		await expect(mapController[method]()).rejects.toThrow(mockError);
	});

	describe.each([
		['getRaids', '/map/raids'],
		['getLootPools', '/map/loot-pools']
	])('%s level parameter', (method, path) => {
		test.each([1, 100])('should add level=%s to the query', async (level) => {
			await mapController[method](level);

			expect(mockApiCaller.request).toHaveBeenCalledWith(
				`http://test-api.com${path}?level=${level}`
			);
		});

		test.each([null, undefined])('should omit the query when level is %s', async (level) => {
			await mapController[method](level);

			expect(mockApiCaller.request).toHaveBeenCalledWith(`http://test-api.com${path}`);
		});

		test.each([0, -1, 1.5, NaN, Infinity, '10', '', true, {}])(
			'should reject invalid level %p',
			async (level) => {
				await expect(mapController[method](level)).rejects.toThrow(TypeError);
				expect(mockApiCaller.request).not.toHaveBeenCalled();
			}
		);
	});
});