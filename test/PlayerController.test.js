import PlayerController from '../src/modules/PlayerController.js';
import WynnApiError from '../src/modules/WynnApiError.js';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';


describe('PlayerController', () => {
	let playerController;
	let mockApiCaller;

	beforeEach(() => {
		jest.clearAllMocks();
		mockApiCaller = {
			url: 'http://test-api.com',
			request: jest.fn()
		};
		playerController = new PlayerController(mockApiCaller);
	});

	test('getPlayer should call API correctly', async () => {
		// GIVEN
		const mockResponse = { data: 'test data' };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await playerController.getPlayer('testPlayer');

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/player/testPlayer'
		);
		expect(result).toEqual(mockResponse);
	});

	test('getPlayerFullStats should call API correctly', async () => {
		// GIVEN
		const mockResponse = { data: 'test data' };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await playerController.getPlayerFullStats('testPlayer');

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/player/testPlayer?fullResult'
		);
		expect(result).toEqual(mockResponse);
	});

	test('getPlayerCharacters should call API correctly', async () => {
		// GIVEN
		const mockResponse = { data: 'test data' };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await playerController.getPlayerCharacters('testPlayer');

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/player/testPlayer/characters'
		);
		expect(result).toEqual(mockResponse);
	});

	test('getPlayerCharacter should call API correctly', async () => {
		// GIVEN
		const mockResponse = { data: 'test data' };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await playerController.getPlayerCharacter('testPlayer', 'testUUID');

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/player/testPlayer/characters/testUUID'
		);
		expect(result).toEqual(mockResponse);
	});

	test('getPlayerCharacterAbilities should call API correctly', async () => {
		// GIVEN
		const mockResponse = { data: 'test data' };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await playerController.getPlayerCharacterAbilities('testPlayer', 'testUUID');

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/player/testPlayer/characters/testUUID/abilities'
		);
		expect(result).toEqual(mockResponse);
	});

	test('getWhoami should call API correctly', async () => {
		// GIVEN
		const mockResponse = { data: 'test data' };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await playerController.getWhoami();

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/player/whoami',
			{ method: 'POST' }
		);
		expect(result).toEqual(mockResponse);
	});

	test('getPlayersOnline should call API correctly', async () => {
		// GIVEN
		const mockResponse = { total: 1, players: { 'uuid-1': 'testPlayer' } };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await playerController.getPlayersOnline('username', 'EU1');

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/player?identifier=username&server=EU1'
		);
		expect(result).toEqual(mockResponse);
	});

	test('getPlayersOnline should use default identifier if none provided', async () => {
		// GIVEN
		const mockResponse = { data: 'test data' };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await playerController.getPlayersOnline();

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/player?identifier=username'
		);
		expect(result).toEqual(mockResponse);
	});

	test('getPlayerLocations should call API correctly', async () => {
		// GIVEN
		const mockResponse = { data: 'test data' };
		mockApiCaller.request.mockResolvedValue(mockResponse);

		// WHEN
		const result = await playerController.getPlayerLocations();

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/map/locations/player',
			{ cacheTime: 15 }
		);
		expect(result).toEqual(mockResponse);
	});

	test('getPlayer should handle errors correctly', async () => {
		// GIVEN
		const mockError = new Error('Network error');
		mockApiCaller.request.mockRejectedValue(mockError);

		// WHEN
		await expect(playerController.getPlayer('testPlayer')).rejects.toThrow(
			mockError
		);

		// THEN
		expect(mockApiCaller.request).toHaveBeenCalledWith(
			'http://test-api.com/player/testPlayer'
		);
	});

	describe('getHuntersInSameServer', () => {
		test('should return list of hunters in the same server', async () => {
			// GIVEN
			jest.spyOn(playerController, 'getPlayerLocations').mockResolvedValue([
				{ name: 'testPlayer', uuid: 'uuid-1', server: 'WC1' },
				{ name: 'otherPlayer', uuid: 'uuid-2', server: 'WC2' }
			]);
			jest.spyOn(playerController, 'getPlayersOnline').mockResolvedValue({
				players: {
					'uuid-1': 'testPlayer',
					'uuid-3': 'hunter',
					'uuid-4': 'idle'
				}
			});
			jest.spyOn(playerController, 'getPlayerFullStats').mockImplementation(async (uuid) => {
				if (uuid === 'uuid-1') return { activeCharacter: 'char-1' };
				if (uuid === 'uuid-3') return { activeCharacter: 'char-3' };
				if (uuid === 'uuid-4') return { activeCharacter: null };
			});
			jest.spyOn(playerController, 'getPlayerCharacter').mockImplementation(async (uuid, char) => {
				if (uuid === 'uuid-1') return { gamemode: ['regular'] };
				if (uuid === 'uuid-3') return { gamemode: ['ironman', 'hunted'] };
			});

			// WHEN
			const hunters = await playerController.getHuntersInSameServer('testPlayer');

			// THEN
			expect(playerController.getPlayerLocations).toHaveBeenCalled();
			expect(playerController.getPlayersOnline).toHaveBeenCalledWith('uuid', 'WC1');
			expect(hunters).toHaveLength(1);
			expect(hunters[0]).toEqual({
				activeCharacter: 'char-3',
				character: { gamemode: ['ironman', 'hunted'] }
			});
		});

		test('should throw error if player is not found', async () => {
			// GIVEN
			jest.spyOn(playerController, 'getPlayerLocations').mockResolvedValue([
				{ name: 'otherPlayer', server: 'WC2' }
			]);

			// WHEN
			await expect(playerController.getHuntersInSameServer('testPlayer')).rejects.toThrow('Player not found');
		});

		test('should work with UUID instead of name', async () => {
			// GIVEN
			jest.spyOn(playerController, 'getPlayerLocations').mockResolvedValue([
				{ name: 'testPlayer', uuid: 'uuid-1', server: 'WC1' }
			]);
			jest.spyOn(playerController, 'getPlayersOnline').mockResolvedValue({ players: {} });

			// WHEN
			await playerController.getHuntersInSameServer('uuid-1');

			// THEN
			expect(playerController.getPlayersOnline).toHaveBeenCalledWith('uuid', 'WC1');
		});
	});

	describe('input sanitization', () => {
		test('encodes path traversal and query injection attempts', async () => {
			mockApiCaller.request.mockResolvedValue({});
			await playerController.getPlayer('../guild/Evil?identifier=uuid#');
			expect(mockApiCaller.request).toHaveBeenCalledWith(
				'http://test-api.com/player/..%2Fguild%2FEvil%3Fidentifier%3Duuid%23'
			);
		});

		test('encodes the server parameter', async () => {
			mockApiCaller.request.mockResolvedValue({});
			await playerController.getPlayersOnline('uuid', 'EU1&x=1');
			expect(mockApiCaller.request).toHaveBeenCalledWith(
				'http://test-api.com/player?identifier=uuid&server=EU1%26x%3D1'
			);
		});

		test('rejects invalid identifiers and empty names', async () => {
			await expect(playerController.getPlayersOnline('evil&x=1')).rejects.toThrow(TypeError);
			await expect(playerController.getPlayer('')).rejects.toThrow(TypeError);
			await expect(playerController.getPlayer(undefined)).rejects.toThrow(TypeError);
			expect(mockApiCaller.request).not.toHaveBeenCalled();
		});
	});

	test('getHuntersInSameServer does not mutate the fetched player data', async () => {
		const fullStats = { activeCharacter: 'char-3' };
		jest.spyOn(playerController, 'getPlayerLocations').mockResolvedValue([{ name: 'p', uuid: 'u', server: 'WC1' }]);
		jest.spyOn(playerController, 'getPlayersOnline').mockResolvedValue({ players: { 'uuid-3': 'h' } });
		jest.spyOn(playerController, 'getPlayerFullStats').mockResolvedValue(fullStats);
		jest.spyOn(playerController, 'getPlayerCharacter').mockResolvedValue({ gamemode: ['hunted'] });

		const hunters = await playerController.getHuntersInSameServer('p');
		expect(hunters[0].character).toEqual({ gamemode: ['hunted'] });
		expect(fullStats).toEqual({ activeCharacter: 'char-3' });
	});

	test('getPlayersOnline rejects an empty server but ignores a null one', async () => {
		mockApiCaller.request.mockResolvedValue({});
		await expect(playerController.getPlayersOnline('uuid', '')).rejects.toThrow(TypeError);
		expect(mockApiCaller.request).not.toHaveBeenCalled();

		await playerController.getPlayersOnline('uuid', null);
		expect(mockApiCaller.request).toHaveBeenCalledWith('http://test-api.com/player?identifier=uuid');
	});

	describe('getHuntersInSameServer requests and errors', () => {
		const hunted = { gamemode: ['hunted'] };
		const fullStats = { activeCharacter: 'c', characters: { c: hunted } };

		const setup = (uuids = ['a', 'b']) => {
			jest.spyOn(playerController, 'getPlayerLocations').mockResolvedValue([
				{ name: 'TestPlayer', uuid: 'uuid-1', server: 'WC1' }
			]);
			jest.spyOn(playerController, 'getPlayersOnline').mockResolvedValue({
				players: Object.fromEntries(uuids.map(uuid => [uuid, uuid]))
			});
			jest.spyOn(playerController, 'getPlayerCharacter').mockResolvedValue(hunted);
			return jest.spyOn(playerController, 'getPlayerFullStats').mockResolvedValue(fullStats);
		};

		test('uses the character included in the full stats', async () => {
			setup(['a']);
			const hunters = await playerController.getHuntersInSameServer('TestPlayer');
			expect(hunters).toEqual([{ ...fullStats, character: hunted }]);
			expect(playerController.getPlayerCharacter).not.toHaveBeenCalled();
		});

		test('fetches the character when the full stats do not include it', async () => {
			setup(['a']).mockResolvedValue({ activeCharacter: 'c', characters: {} });
			const hunters = await playerController.getHuntersInSameServer('TestPlayer');
			expect(hunters).toHaveLength(1);
			expect(playerController.getPlayerCharacter).toHaveBeenCalledWith('a', 'c');
		});

		test('matches the username case-insensitively', async () => {
			setup(['a']);
			await expect(playerController.getHuntersInSameServer('testplayer')).resolves.toHaveLength(1);
		});

		test('throws when the player is not on a server', async () => {
			jest.spyOn(playerController, 'getPlayerLocations').mockResolvedValue([{ name: 'p', uuid: 'u' }]);
			await expect(playerController.getHuntersInSameServer('p')).rejects.toThrow('Player not found on a server');
		});

		test.each([404, 403])('skips a player whose request fails with %i', async (status) => {
			setup().mockImplementation(async (uuid) => {
				if (uuid === 'a') throw new WynnApiError('nope', { status });
				return fullStats;
			});
			await expect(playerController.getHuntersInSameServer('TestPlayer')).resolves.toHaveLength(1);
		});

		test.each([
			['401', new WynnApiError('unauthorized', { status: 401 })],
			['429', new WynnApiError('rate limited', { status: 429 })],
			['network', new WynnApiError('Network error')],
			['unexpected', new Error('boom')]
		])('rethrows %s errors', async (_name, error) => {
			setup().mockRejectedValue(error);
			await expect(playerController.getHuntersInSameServer('TestPlayer')).rejects.toBe(error);
		});

		test('stops starting requests after a fatal error', async () => {
			const spy = setup(['a', 'b', 'c']).mockRejectedValue(new Error('boom'));
			await expect(playerController.getHuntersInSameServer('TestPlayer', { concurrency: 1 })).rejects.toThrow('boom');
			expect(spy).toHaveBeenCalledTimes(1);
		});

		test.each([[undefined, 5], [2, 2]])('limits concurrency (%s)', async (concurrency, expected) => {
			let active = 0;
			let max = 0;
			const spy = setup(Array.from({ length: 12 }, (_, i) => `u${i}`)).mockImplementation(async () => {
				max = Math.max(max, ++active);
				await new Promise(resolve => setImmediate(resolve));
				active--;
				return fullStats;
			});
			const hunters = await playerController.getHuntersInSameServer('TestPlayer', { concurrency });
			expect(hunters).toHaveLength(12);
			expect(spy).toHaveBeenCalledTimes(12);
			expect(max).toBe(expected);
		});

		test.each(['', '   ', undefined, null])('rejects usernameOrUUID %p before any request', async (value) => {
			setup();
			await expect(playerController.getHuntersInSameServer(value)).rejects.toThrow(TypeError);
			expect(playerController.getPlayerLocations).not.toHaveBeenCalled();
		});

		test.each([0, -1, 1.5, '2', NaN])('rejects concurrency %p', async (concurrency) => {
			setup();
			await expect(playerController.getHuntersInSameServer('TestPlayer', { concurrency })).rejects.toThrow(TypeError);
			expect(playerController.getPlayerLocations).not.toHaveBeenCalled();
		});
	});
});
