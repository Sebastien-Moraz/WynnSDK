import OAuthController from "../src/modules/OAuthController.js";
import {beforeEach, describe, expect, jest, test} from "@jest/globals";


describe("OAuthController", () => {
	let oauthController;
	let mockApiCaller;

	const params = {
		grant_type: "authorization_code",
		code: "the code&=",
		redirect_uri: "https://example.com/callback",
		client_id: "client-id"
	};

	beforeEach(() => {
		jest.clearAllMocks();
		mockApiCaller = {
			url: "http://test-api.com",
			request: jest.fn()
		};
		oauthController = new OAuthController(mockApiCaller);
	});

	const sentForm = () => {
		expect(mockApiCaller.request).toHaveBeenCalledTimes(1);
		const [url, options] = mockApiCaller.request.mock.calls[0];
		expect(url).toBe("http://test-api.com/oauth/token");
		expect(options.method).toBe("POST");
		expect(options.auth).toBe(false);
		expect(options.body).toBeInstanceOf(URLSearchParams);
		return Object.fromEntries(options.body);
	};

	test("getMe should call API correctly", async () => {
		const mockResponse = { data: "test data" };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		const result = await oauthController.getMe();

		expect(mockApiCaller.request).toHaveBeenCalledWith("http://test-api.com/oauth/me");
		expect(result).toEqual(mockResponse);
	});

	test("getMe should handle errors correctly", async () => {
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);

		await expect(oauthController.getMe()).rejects.toThrow(mockError);
	});

	test("exchangeToken should send only the required fields", async () => {
		const mockResponse = { access_token: "token" };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		const result = await oauthController.exchangeToken(params);

		expect(sentForm()).toEqual(params);
		expect(result).toEqual(mockResponse);
	});

	test.each(["client_secret", "code_verifier"])("exchangeToken should send %s", async (name) => {
		await oauthController.exchangeToken({ ...params, [name]: "value" });

		expect(sentForm()).toEqual({ ...params, [name]: "value" });
	});

	test("exchangeToken should omit unknown, null and undefined fields", async () => {
		await oauthController.exchangeToken({
			...params,
			client_secret: null,
			code_verifier: undefined,
			password: "leak"
		});

		expect(sentForm()).toEqual(params);
	});

	test("exchangeToken should accept an object without prototype", async () => {
		await oauthController.exchangeToken(Object.assign(Object.create(null), params));

		expect(sentForm()).toEqual(params);
	});

	test("exchangeToken should handle errors correctly", async () => {
		const mockError = new Error("Network error");
		mockApiCaller.request.mockRejectedValue(mockError);

		await expect(oauthController.exchangeToken(params)).rejects.toThrow(mockError);
	});

	test.each([undefined, null, "code", 42, [], new URLSearchParams(), new Date()])(
		"exchangeToken should reject params %p",
		async (value) => {
			await expect(oauthController.exchangeToken(value)).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		}
	);

	describe.each(["grant_type", "code", "redirect_uri", "client_id"])("required field %s", (name) => {
		test.each([undefined, null, "", 42, {}])("should reject %p", async (value) => {
			await expect(oauthController.exchangeToken({ ...params, [name]: value }))
				.rejects.toThrow(new TypeError(`${name} must be a non-empty string`));
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});
	});

	describe.each(["client_secret", "code_verifier"])("optional field %s", (name) => {
		test.each(["", 42, false, {}])("should reject %p", async (value) => {
			await expect(oauthController.exchangeToken({ ...params, [name]: value }))
				.rejects.toThrow(new TypeError(`${name} must be a non-empty string`));
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});
	});
});
