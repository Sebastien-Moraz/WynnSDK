import BaseController from "./BaseController.js";

const REQUIRED_FIELDS = ['grant_type', 'code', 'redirect_uri', 'client_id'];
const OPTIONAL_FIELDS = ['client_secret', 'code_verifier'];

const isPlainObject = (value) => {
	if (value === null || typeof value !== 'object') return false;
	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
};

// Never include the value in the message: it may be a secret, and errors end up in logs.
const assertNonEmptyString = (value, name) => {
	if (typeof value !== 'string' || value === '') {
		throw new TypeError(`${name} must be a non-empty string`);
	}
};

export default class OAuthController extends BaseController {
	/**
	 * Get the account linked to the current access token
	 * @returns {Promise<Object>} The authenticated user data
	 */
	async getMe() {
		return this.get('/oauth/me');
	}

	/**
	 * Exchange an authorization code for an access token
	 * @param params {Object} Token request parameters, any other property is ignored
	 * @param params.grant_type {string} The OAuth2 grant type
	 * @param params.code {string} The authorization code
	 * @param params.redirect_uri {string} The redirect URI used to obtain the code
	 * @param params.client_id {string} The application client ID
	 * @param [params.client_secret] {string} The application client secret
	 * @param [params.code_verifier] {string} The PKCE code verifier
	 * @returns {Promise<Object>} The token response
	 */
	async exchangeToken(params) {
		if (!isPlainObject(params)) {
			throw new TypeError('params must be a plain object');
		}
		// The API only accepts application/x-www-form-urlencoded, not JSON.
		const form = new URLSearchParams();
		for (const name of REQUIRED_FIELDS) {
			const value = params[name];
			assertNonEmptyString(value, name);
			form.set(name, value);
		}
		for (const name of OPTIONAL_FIELDS) {
			const value = params[name];
			if (value === undefined || value === null) continue;
			assertNonEmptyString(value, name);
			form.set(name, value);
		}
		return this.post('/oauth/token', { body: form, auth: false });
	}
}
