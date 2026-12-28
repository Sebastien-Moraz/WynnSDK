import BaseController from "./BaseController.js";
import { enc, oneOf } from "./encode.js";
import WynnApiError from "./WynnApiError.js";

const IDENTIFIERS = ['username', 'uuid'];
const DEFAULT_CONCURRENCY = 5;

export default class PlayerController extends BaseController {
	/**
	 * @param usernameOrUUID {string}
	 * @param suffix {string} Already encoded path or query appended to the player path
	 * @returns {string}
	 */
	#playerPath(usernameOrUUID, suffix = '') {
		return `/player/${enc(usernameOrUUID, 'usernameOrUUID')}${suffix}`;
	}

	/**
	 * Get player data by username or UUID
	 * @param usernameOrUUID {string} The username or UUID of the player
	 * @returns {Promise<Object>} The short player data
	 */
	async getPlayer(usernameOrUUID) {
		return this.get(this.#playerPath(usernameOrUUID));
	}

	/**
	 * Get full player stats by username or UUID
	 * @param usernameOrUUID {string} The username or UUID of the player
	 * @returns {Promise<Object>} The full player data
	 */
	async getPlayerFullStats(usernameOrUUID) {
		return this.get(this.#playerPath(usernameOrUUID, '?fullResult'));
	}

	/**
	 * Get all player characters by username or UUID
	 * @param usernameOrUUID {string} The username or UUID of the player
	 * @returns {Promise<Object>} The player characters
	 */
	async getPlayerCharacters(usernameOrUUID) {
		return this.get(this.#playerPath(usernameOrUUID, '/characters'));
	}

	/**
	 * Get player character data by username or UUID and character UUID
	 * @param usernameOrUUID {string} The username or UUID of the player
	 * @param characterUUID {string} The UUID of the character
	 * @returns {Promise<Object>} The character data
	 */
	async getPlayerCharacter(usernameOrUUID, characterUUID) {
		return this.get(this.#playerPath(usernameOrUUID, `/characters/${enc(characterUUID, 'characterUUID')}`));
	}

	/**
	 * Get player character abilities by username or UUID and character UUID
	 * @param usernameOrUUID {string} The username or UUID of the player
	 * @param characterUUID {string} The UUID of the character
	 * @returns {Promise<Object>} The character abilities
	 */
	async getPlayerCharacterAbilities(usernameOrUUID, characterUUID) {
		return this.get(this.#playerPath(usernameOrUUID, `/characters/${enc(characterUUID, 'characterUUID')}/abilities`));
	}

	/**
	 * Get all players connected with your public IP address
	 * @returns {Promise<Object>} The players connected with your public IP address
	 */
	async getWhoami() {
		return this.post('/player/whoami');
	}

	/**
	 * Get online players, optionally filtered by server
	 * @param identifier {"username"|"uuid"} The identifier used as key
	 * @param server {string|null} The server to filter on (optional, e.g. "EU1", "US2")
	 * @returns {Promise<Object>} The online players
	 */
	async getPlayersOnline(identifier = "username", server = null) {
		oneOf(identifier, IDENTIFIERS, 'identifier');
		const serverParam = server !== null && server !== undefined ? `&server=${enc(server, 'server')}` : "";
		return this.get(`/player?identifier=${identifier}${serverParam}`);
	}

	/**
	 * Get player, guild, party and friends locations for players connected with your public IP address
	 * @returns {Promise<Object[]>} The player, guild, party and friends locations
	 */
	async getPlayerLocations() {
		return this.get(`/map/locations/player`, { cacheTime: 15 });
	}

	/**
	 * Get the list of hunters in the same server as the specified player
	 * @warning This method makes a lot of requests to the API, so use it with caution
	 * @param usernameOrUUID {string} The username (case-insensitive) or UUID of a player connected with your public IP address
	 * @param options {{concurrency?: number}} [options] Maximum number of players fetched at once (default 5)
	 * @returns {Promise<Object[]>} The full stats of each hunter, with their active character in `character`
	 */
	async getHuntersInSameServer(usernameOrUUID, options = {}) {
		enc(usernameOrUUID, 'usernameOrUUID');
		const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
		if (!Number.isInteger(concurrency) || concurrency < 1) {
			throw new TypeError('concurrency must be a positive integer');
		}

		const loggedPlayers = await this.getPlayerLocations();
		const username = String(usernameOrUUID).toLowerCase();
		const targetPlayer = loggedPlayers.find(player =>
			player.name?.toLowerCase() === username || player.uuid === usernameOrUUID
		);
		if (!targetPlayer) {
			throw new Error('Player not found');
		}
		if (!targetPlayer.server) {
			throw new Error('Player not found on a server');
		}

		const online = await this.getPlayersOnline("uuid", targetPlayer.server);
		const uuids = Object.keys(online.players ?? {});
		const hunters = new Array(uuids.length).fill(null);
		let next = 0;
		let failed = false;

		const worker = async () => {
			while (!failed && next < uuids.length) {
				const index = next++;
				try {
					hunters[index] = await this.#findHunter(uuids[index]);
				} catch (error) {
					// Stop the other workers from starting new requests.
					failed = true;
					throw error;
				}
			}
		};
		await Promise.all(Array.from({ length: Math.min(concurrency, uuids.length) }, worker));
		return hunters.filter(Boolean);
	}

	/**
	 * @param uuid {string}
	 * @returns {Promise<Object|null>} The player's data if their active character is hunted.
	 *   Null otherwise, or if the player's data is missing (404) or private (403).
	 */
	async #findHunter(uuid) {
		try {
			const playerData = await this.getPlayerFullStats(uuid);
			if (!playerData?.activeCharacter) return null;

			const character = playerData.characters?.[playerData.activeCharacter]
				?? await this.getPlayerCharacter(uuid, playerData.activeCharacter);
			if (!character?.gamemode?.includes("hunted")) return null;

			return { ...playerData, character };
		} catch (error) {
			if (error instanceof WynnApiError && (error.status === 404 || error.status === 403)) {
				return null;
			}
			throw error;
		}
	}
}
