import ClassController from "../src/modules/ClassController.js";
import {beforeEach, describe, expect, jest, test} from "@jest/globals";


describe("ClassController", () => {
	let classController;
	let mockApiCaller;
	
	beforeEach(() => {
		jest.clearAllMocks();
		mockApiCaller = {
			url: "http://test-api.com",
			request: jest.fn()
		};
		classController = new ClassController(mockApiCaller);
	});
	
	test("getClassList should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await classController.getClassList();

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/classes"
		);
		expect(result).toEqual(mockResponse);
	});
	
	test("getClass should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await classController.getClass("warrior");

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/classes/warrior"
		);
		expect(result).toEqual(mockResponse);
	});
	
	test("getClassList should handle errors correctly", async () => {
		// GIVEN
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);
		
		// WHEN
		await expect(classController.getClassList()).rejects.toThrow(
			mockError
		);
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/classes"
		);
	});
	
	test("getClass should handle errors correctly", async () => {
		// GIVEN
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);
		
		// WHEN
		await expect(classController.getClass("warrior")).rejects.toThrow(
			mockError
		);
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/classes/warrior"
		);
	});
})