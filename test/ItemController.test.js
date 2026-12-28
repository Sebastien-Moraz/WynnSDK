import ItemController from "../src/modules/ItemController.js";
import { beforeEach, describe, expect, jest, test } from "@jest/globals";


describe("ItemController", () => {
	let itemController;
	let mockApiCaller;

	beforeEach(() => {
		jest.clearAllMocks();
		mockApiCaller = {
			url: "http://test-api.com",
			request: jest.fn()
		};
		itemController = new ItemController(mockApiCaller);
	});

	test("getItemList should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await itemController.getItemList();

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/item/database?page=1"
		);
		expect(result).toEqual(mockResponse);
	});

	test("getItemList should call API with page number", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await itemController.getItemList(2);

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/item/database?page=2"
		);
		expect(result).toEqual(mockResponse);
	});

	test("getItemList should handle errors correctly", async () => {
		// GIVEN
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);

		// WHEN
		await expect(itemController.getItemList()).rejects.toThrow(
			mockError
		);

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/item/database?page=1"
		);
	});

	test("getItemFullList should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await itemController.getItemFullList();

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/item/database?fullResult"
		);
		expect(result).toEqual(mockResponse);
	});

	test("getItemFullList should handle errors correctly", async () => {
		// GIVEN
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);

		// WHEN
		await expect(itemController.getItemFullList()).rejects.toThrow(
			mockError
		);

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/item/database?fullResult"
		);
	});

	test("searchItem should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await itemController.searchItem("test");

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/item/search/test"
		);
		expect(result).toEqual(mockResponse);
	});

	test("searchItem should handle errors correctly", async () => {
		// GIVEN
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);

		// WHEN
		await expect(itemController.searchItem("test")).rejects.toThrow(
			mockError
		);

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/item/search/test"
		);
	});

	test("getItemMetadata should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await itemController.getItemMetadata();

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/item/metadata"
		);
		expect(result).toEqual(mockResponse);
	});

	test("getItemMetadata should handle errors correctly", async () => {
		// GIVEN
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);

		// WHEN
		await expect(itemController.getItemMetadata()).rejects.toThrow(
			mockError
		);

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/item/metadata"
		);
	});

	test.each([0, -1, 1.5, "1", NaN])("getItemList rejects page %p", async (page) => {
		await expect(itemController.getItemList(page)).rejects.toThrow(TypeError);
		expect(mockApiCaller.request).not.toHaveBeenCalled();
	});

	test.each(["", "   ", undefined])("searchItem rejects query %p", async (query) => {
		await expect(itemController.searchItem(query)).rejects.toThrow(TypeError);
		expect(mockApiCaller.request).not.toHaveBeenCalled();
	});

	const BASE = "http://test-api.com";

	test.each([
		[undefined, "/item/metadata"],
		[null, "/item/metadata"],
		[{ static: false }, "/item/metadata"],
		[{ static: true }, "/item/metadata?static"],
	])("getItemMetadata with options %p calls %s", async (options, path) => {
		await itemController.getItemMetadata(options);
		expect(mockApiCaller.request).toHaveBeenCalledWith(BASE + path);
	});

	test.each(["true", 1, null])("getItemMetadata rejects static %p", async (value) => {
		await expect(itemController.getItemMetadata({ static: value })).rejects.toThrow(TypeError);
		expect(mockApiCaller.request).not.toHaveBeenCalled();
	});

	test.each([
		["getRecipeList", [], "/item/recipe/database?page=1"],
		["getRecipeList", [3], "/item/recipe/database?page=3"],
		["getRecipeFullList", [], "/item/recipe/database?full_result"],
		["getItemSets", [], "/item/sets"],
	])("%s(%p) calls %s", async (method, args, path) => {
		const response = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(response);

		await expect(itemController[method](...args)).resolves.toBe(response);
		expect(mockApiCaller.request).toHaveBeenCalledWith(BASE + path);
	});

	test.each([0, -1, 1.5, "1", NaN, null])("getRecipeList rejects page %p", async (page) => {
		await expect(itemController.getRecipeList(page)).rejects.toThrow(TypeError);
		expect(mockApiCaller.request).not.toHaveBeenCalled();
	});

	describe.each([
		["searchItems", "/item/search", "fullResult"],
		["searchRecipes", "/item/recipe/search", "full_result"],
	])("%s", (method, path, fullResultParam) => {
		const filters = { type: ["weapon"] };

		const expectPost = (url, body) => {
			expect(mockApiCaller.request).toHaveBeenCalledWith(BASE + url, { body, method: "POST" });
		};

		test("defaults to empty filters and page 1", async () => {
			const response = { results: [] };
			mockApiCaller.request.mockResolvedValue(response);

			await expect(itemController[method]()).resolves.toBe(response);
			expectPost(`${path}?page=1`, {});
		});

		test.each([
			[null, 1],
			[{ page: 4 }, 4],
			[{ page: 2, fullResult: false }, 2],
		])("with options %p requests page %p", async (options, page) => {
			await itemController[method](filters, options);
			expectPost(`${path}?page=${page}`, filters);
		});

		test("requests the full result and ignores page", async () => {
			await itemController[method](filters, { fullResult: true, page: 0 });
			expectPost(`${path}?${fullResultParam}`, filters);
		});

		test("accepts an object without prototype", async () => {
			const bare = Object.create(null);
			await itemController[method](bare);
			expectPost(`${path}?page=1`, bare);
		});

		test.each([null, [], "a", 1, new Map()])("rejects filters %p", async (value) => {
			await expect(itemController[method](value)).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});

		test.each([0, -1, 1.5, "1", NaN])("rejects page %p", async (page) => {
			await expect(itemController[method](filters, { page })).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});

		test.each(["true", 1, null])("rejects fullResult %p", async (fullResult) => {
			await expect(itemController[method](filters, { fullResult })).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});

		test("propagates errors", async () => {
			const error = new Error("Network error");
			mockApiCaller.request.mockRejectedValue(error);

			await expect(itemController[method](filters)).rejects.toThrow(error);
		});
	});
});
