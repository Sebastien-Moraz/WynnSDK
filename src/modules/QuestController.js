import BaseController from "./BaseController.js";
import WynnApiError from "./WynnApiError.js";

export default class QuestController extends BaseController {
	/**
	 * Get quests count
	 * @returns {Promise<number>} The number of quests available
	 * @throws {WynnApiError} If the response does not contain a quest count
	 */
	async getQuestCount() {
		const data = await this.get(`/map/quests`);
		if (typeof data?.quests !== 'number') {
			throw new WynnApiError('Invalid quest count response', { url: '/map/quests', status: null, body: data });
		}
		return data.quests;
	}
}
