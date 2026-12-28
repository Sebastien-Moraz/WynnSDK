import GuildController from "../src/modules/GuildController.js";
import {beforeEach, describe, expect, jest, test} from "@jest/globals";


describe("GuildController", () => {
	let guildController;
	let mockApiCaller;
	
	beforeEach(() => {
		jest.clearAllMocks();
		mockApiCaller = {
			url: "http://test-api.com",
			request: jest.fn()
		};
		guildController = new GuildController(mockApiCaller);
	});
	
	test("getGuild should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);
		
		// WHEN
		const result = await guildController.getGuild("testGuild");
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/testGuild?identifier=username"
		);
		expect(result).toEqual(mockResponse);
	});
	
	test("getGuild with identifier should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);
		
		// WHEN
		const result = await guildController.getGuild("testGuild", "uuid");
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/testGuild?identifier=uuid"
		);
		expect(result).toEqual(mockResponse);
	});
	
	test("getGuild should handle errors correctly", async () => {
		// GIVEN
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);
		
		// WHEN
		await expect(guildController.getGuild("testGuild")).rejects.toThrow(
			mockError
		);
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/testGuild?identifier=username"
		);
	});
	
	test("getGuildByPrefix should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);
		
		// WHEN
		const result = await guildController.getGuildByPrefix("testPrefix");
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/prefix/testPrefix?identifier=username"
		);
		expect(result).toEqual(mockResponse);
	});
	
	test("getGuildByPrefix with identifier should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);
		
		// WHEN
		const result = await guildController.getGuildByPrefix("testPrefix", "uuid");
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/prefix/testPrefix?identifier=uuid"
		);
		expect(result).toEqual(mockResponse);
	});
	
	test("getGuildByPrefix should handle errors correctly", async () => {
		// GIVEN
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);
		
		// WHEN
		await expect(guildController.getGuildByPrefix("testPrefix")).rejects.toThrow(
			mockError
		);
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/prefix/testPrefix?identifier=username"
		);
	});
	
	test("getGuildList should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);
		
		// WHEN
		const result = await guildController.getGuildList();
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/list/guild?identifier=name"
		);
		expect(result).toEqual(mockResponse);
	});
	
	test("getGuildList with identifier should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);
		
		// WHEN
		const result = await guildController.getGuildList("name");
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/list/guild?identifier=name"
		);
		expect(result).toEqual(mockResponse);
	});
	
	test("getGuildList should handle errors correctly", async () => {
		// GIVEN
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);
		
		// WHEN
		await expect(guildController.getGuildList()).rejects.toThrow(mockError);
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/list/guild?identifier=name"
		);
	});
	
	test("getGuildTerritoryList should call API correctly", async () => {
		// GIVEN
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);
		
		// WHEN
		const result = await guildController.getGuildTerritoryList();
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/list/territory"
		);
		expect(result).toEqual(mockResponse);
	});
	
	test("getGuildTerritoryList should handle errors correctly", async () => {
		// GIVEN
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);
		
		// WHEN
		await expect(guildController.getGuildTerritoryList()).rejects.toThrow(
			mockError
		);
		
		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			"http://test-api.com/guild/list/territory"
		);
	});

	test('encodes guild names and rejects invalid identifiers', async () => {
		mockApiCaller.request.mockResolvedValue({});
		await guildController.getGuild('Forgotten Library');
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/guild/Forgotten%20Library?identifier=username'
		);
		await expect(guildController.getGuild('X', 'evil')).rejects.toThrow(TypeError);
		await expect(guildController.getGuildList('username')).rejects.toThrow(TypeError);
	});

	test.each([
		[[], 'username'],
		[['username'], 'username'],
		[['uuid'], 'uuid'],
	])('getGuildByUuid with identifier args %j uses identifier=%s', async (args, identifier) => {
		const mockResponse = { data: 'test data' };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		const result = await guildController.getGuildByUuid('1234-abcd', ...args);

		expect(mockApiCaller.request).toHaveBeenCalledWith(
			`http://test-api.com/guild/uuid/1234-abcd?identifier=${identifier}`
		);
		expect(result).toEqual(mockResponse);
	});

	test('getGuildByUuid encodes the guild UUID', async () => {
		mockApiCaller.request.mockResolvedValue({});

		await guildController.getGuildByUuid('../a?b&c#d');

		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/guild/uuid/..%2Fa%3Fb%26c%23d?identifier=username'
		);
	});

	test('getGuildByUuid rejects an invalid identifier without calling the API', async () => {
		await expect(guildController.getGuildByUuid('1234-abcd', 'name')).rejects.toThrow(TypeError);
		expect(mockApiCaller.request).not.toHaveBeenCalled();
	});

	test.each([undefined, null, '', '   ', '.', '..', {}, NaN, '\uD800'])(
		'getGuildByUuid rejects invalid guildUUID %p without calling the API',
		async (guildUUID) => {
			await expect(guildController.getGuildByUuid(guildUUID)).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		}
	);

	test('getGuildByUuid should handle errors correctly', async () => {
		const mockError = new Error('Network error');
		mockApiCaller.request.mockRejectedValue(mockError);

		await expect(guildController.getGuildByUuid('1234-abcd')).rejects.toThrow(mockError);
	});

	test('getGuildSeasons should call API correctly', async () => {
		const mockResponse = { data: 'test data' };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		const result = await guildController.getGuildSeasons();

		expect(mockApiCaller.request).toHaveBeenCalledWith('http://test-api.com/guild/seasons');
		expect(result).toEqual(mockResponse);
	});

	test('getGuildSeasons should handle errors correctly', async () => {
		const mockError = new Error('Network error');
		mockApiCaller.request.mockRejectedValue(mockError);

		await expect(guildController.getGuildSeasons()).rejects.toThrow(mockError);
	});
});
