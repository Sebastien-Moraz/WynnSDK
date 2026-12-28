// Compile-only check of the public type definitions (run with `npm run typecheck`).
import WynnSDK, { WynnSDK as Named, WynnApiError } from 'wynnsdk';
import type {
    AbilityMap, AbilityNode, AbilityTree, AspectData, CharacterData, ClassData, ClassShort,
    FetchLike, GuildData, GuildList, GuildMember, GuildTerritory, HunterData, ItemData,
    ItemListResponse, ItemMetadataResponse, LeaderboardEntry, MapMarker, NewsArticle,
    PlayerCharacterShort, PlayerData, PlayerFullData, PlayerLocation, PlayersOnlineResponse,
    SearchResponse, SearchLimitedResponse, SearchOptions, GuildListIdentifier, WhoamiPlayer, WynnSDKOptions,
    GatheringNode, GlobalData, GuildListByName, GuildListByUuid, GuildSeason, ItemSetData,
    ItemStaticMetadataResponse, MapCamp, MapLootPool, MapRaid, MultipleObjectsReturnedErrorBody,
    OAuthMeResponse, OAuthTokenResponse, PlayerRestrictions, PublisherArticle,
    PublisherArticleListResponse, RecipeData, RecipeListResponse, SearchCategory, SearchGuild,
    TimeTrial, TimeTrialProgress, WorldEvent,
} from 'wynnsdk';

declare const customFetch: FetchLike;

function constructors() {
    const options: WynnSDKOptions = {
        token: null,
        timeout: 5000,
        maxRetries: 1,
        maxRetryDelay: 30000,
        clone: false,
        debug: true,
        fetch: customFetch,
    };
    new WynnSDK();
    new WynnSDK(null);
    new WynnSDK('token', { timeout: 5000, fetch: customFetch });
    new WynnSDK(options);
    new WynnSDK({ fetch: globalThis.fetch });
    new Named({ token: 'token', debug: true });

    // @ts-expect-error timeout must be a number
    new WynnSDK({ timeout: '5000' });
    // @ts-expect-error maxRetryDelay must be a number
    new WynnSDK({ maxRetryDelay: '1' });
    // @ts-expect-error clone must be a boolean
    new WynnSDK({ clone: 'no' });
    // @ts-expect-error fetch must be a function
    new WynnSDK({ fetch: 'fetch' });
    // @ts-expect-error unknown option
    new WynnSDK({ retries: 3 });
    // @ts-expect-error the token must be a string
    new WynnSDK(42);
    // @ts-expect-error the token cannot be repeated in the second argument
    new WynnSDK('token', { token: 'other' });
}

async function methods(sdk: WynnSDK) {
    const player: PlayerData = await sdk.player.getPlayer('Salted');
    const full: PlayerFullData = await sdk.player.getPlayerFullStats('Salted');
    const characters: Record<string, PlayerCharacterShort> = await sdk.player.getPlayerCharacters('Salted');
    const character: CharacterData = await sdk.player.getPlayerCharacter('Salted', 'uuid');
    const abilities: AbilityNode[] = await sdk.player.getPlayerCharacterAbilities('Salted', 'uuid');
    const whoami: Record<string, WhoamiPlayer> = await sdk.player.getWhoami();
    const online: PlayersOnlineResponse = await sdk.player.getPlayersOnline();
    await sdk.player.getPlayersOnline('uuid', 'EU1');
    await sdk.player.getPlayersOnline('username', null);
    const locations: PlayerLocation[] = await sdk.player.getPlayerLocations();
    const hunters: HunterData[] = await sdk.player.getHuntersInSameServer('Salted');
    await sdk.player.getHuntersInSameServer('Salted', { concurrency: 4 });

    const guild: GuildData = await sdk.guild.getGuild('Forgotten Library', 'uuid');
    const byPrefix: GuildData = await sdk.guild.getGuildByPrefix('ANO');
    const guildList: GuildList = await sdk.guild.getGuildList('uuid');
    const listDefault: GuildListByName = await sdk.guild.getGuildList();
    const listByName: GuildListByName = await sdk.guild.getGuildList('name');
    const listByUuid: GuildListByUuid = await sdk.guild.getGuildList('uuid');
    const identifier = 'uuid' as 'name' | 'uuid';
    const either: GuildList = await sdk.guild.getGuildList(identifier);
    const byUuid: GuildData = await sdk.guild.getGuildByUuid('uuid');
    await sdk.guild.getGuildByUuid('uuid', 'uuid');
    const seasons: Record<string, GuildSeason> = await sdk.guild.getGuildSeasons();
    const territories: Record<string, GuildTerritory> = await sdk.guild.getGuildTerritoryList();

    const page: ItemListResponse = await sdk.item.getItemList(2);
    const allItems: ItemData[] = await sdk.item.getItemFullList();
    const found: ItemData[] = await sdk.item.searchItem('idol');
    const metadata: ItemMetadataResponse = await sdk.item.getItemMetadata();

    const board: Record<string, LeaderboardEntry> = await sdk.leaderboard.getLeaderboard('guildLevel', 10);
    const categories: string[] = await sdk.leaderboard.getLeaderboardCategories();

    const tree: AbilityTree = await sdk.ability.getAbilityTree('mage');
    const map: AbilityMap = await sdk.ability.getAbilityMap('mage');
    const aspects: AspectData[] = await sdk.aspect.getAspectList('mage');
    const classes: Record<string, ClassShort> = await sdk.class.getClassList();
    const mage: ClassData = await sdk.class.getClass('mage');
    const markers: MapMarker[] = await sdk.map.getMapMarkers();
    const news: NewsArticle[] = await sdk.news.getNews();
    const count: number = await sdk.quest.getQuestCount();

    const results: SearchResponse = await sdk.search('idol');
    const cleared: void = sdk.clearCache();
}

async function newMethods(sdk: WynnSDK) {
    await sdk.player.getPlayersOnline('uuid', 1);

    const category: SearchCategory = 'guilds_prefix';
    await sdk.search('idol', { only: ['players', category, 'future_category'], limited: true });
    await sdk.search('idol', {});

    const plain: ItemMetadataResponse = await sdk.item.getItemMetadata({ static: false });
    const staticData: ItemStaticMetadataResponse = await sdk.item.getItemMetadata({ static: true });

    const items: ItemListResponse = await sdk.item.searchItems();
    await sdk.item.searchItems({ query: 'idol', type: ['weapon'], levelRange: [1, 50] }, { page: 2 });
    const everyItem: ItemData[] = await sdk.item.searchItems({}, { fullResult: true });

    const recipes: RecipeListResponse = await sdk.item.getRecipeList(2);
    const allRecipes: RecipeData[] = await sdk.item.getRecipeFullList();
    const recipePage: RecipeListResponse = await sdk.item.searchRecipes();
    await sdk.item.searchRecipes({ skill: 'jeweling', level: [1, 10] }, { page: 2 });
    const everyRecipe: RecipeData[] = await sdk.item.searchRecipes({}, { fullResult: true });
    const sets: Record<string, ItemSetData> = await sdk.item.getItemSets();

    const events: WorldEvent[] = await sdk.map.getWorldEvents();
    const camps: MapCamp[] = await sdk.map.getCamps();
    const raids: MapRaid[] = await sdk.map.getRaids();
    await sdk.map.getRaids(100);
    await sdk.map.getRaids(null);
    const pools: MapLootPool[] = await sdk.map.getLootPools();
    await sdk.map.getLootPools(100);
    const nodes: GatheringNode[] = await sdk.map.getGatheringNodes();
    const trials: TimeTrial[] = await sdk.map.getTimeTrials();

    const articles: PublisherArticleListResponse = await sdk.news.getArticles('blog', 2);
    const article: PublisherArticle = await sdk.news.getArticle('blog', 1);
    await sdk.news.getArticle('poll', 'pk');
    await sdk.news.searchArticles('event');
    const matches: PublisherArticleListResponse =
        await sdk.news.searchArticles('blog', { query: 'patch', tags: ['hotfix'] }, 2);
    const videos: Record<string, string> = await sdk.news.getVideos();

    const me: OAuthMeResponse = await sdk.oauth.getMe();
    const token: OAuthTokenResponse = await sdk.oauth.exchangeToken({
        grant_type: 'authorization_code',
        code: 'code',
        redirect_uri: 'https://example.com/callback',
        client_id: 'id',
        code_verifier: 'verifier',
    });
}

function newFields(
    body: MultipleObjectsReturnedErrorBody, territory: GuildTerritory, global: GlobalData,
    character: CharacterData, player: PlayerData, restrictions: PlayerRestrictions,
    member: GuildMember, search: SearchLimitedResponse, searchGuild: SearchGuild, item: ItemData,
    entry: LeaderboardEntry,
) {
    const code: 300 = body.code;
    const objects: Record<string, unknown> = body.objects;

    const guildHq: string | undefined = territory.guild.hq;
    const hq: boolean | undefined = territory.hq;
    const stored: number | undefined = territory.resources?.[0].stored;
    const links: string[] | undefined = territory.links;
    const treasury: string | undefined = territory.treasury;
    const defences: string | undefined = territory.defences;

    const trials: TimeTrialProgress | undefined = global.timeTrials ?? character.timeTrials;
    const guildRaids: number | undefined = global.currentGuildRaids?.total;
    const cosmetics: Record<string, unknown> | null | undefined = player.activeCosmetics;
    const access: boolean | undefined = restrictions.characterListAccess ?? restrictions.huntedCharacterAccess;

    search.articles;
    search.players = ['name'];
    search.guilds = ['name'];
    search.guildsPrefix = ['name'];
    search.items = ['name'];
    search.territories = ['name'];
    search.discoveries = ['name'];
    searchGuild.banner?.base;

    const gathering: string | undefined = item.gathering ?? item.set;
    const chance: number | undefined = item.chances?.['ore'];
    const characterData: CharacterData | undefined = entry.characterData;
    const ids: string | undefined = entry.characterUuid ?? entry.characterType ?? entry.shortenedRank;

    // @ts-expect-error uuid is absent with identifier = 'uuid'
    const uuid: string = member.uuid;
    // @ts-expect-error requirements is optional
    item.requirements.level;
}

function responseShapes(
    player: PlayerData, character: CharacterData, member: GuildMember, guild: GuildData,
    item: ItemData, list: ItemListResponse, location: PlayerLocation, tree: AbilityTree,
) {
    guild.members.captain;
    const lastJoin: string | null = member.lastJoin;
    const server: string | null = location.server;
    const prev: number | null = list.controller.prev;
    const links: string[] | null = tree.pages['1']['node'].links;

    // @ts-expect-error legacyRankColour can be null
    player.legacyRankColour.main;
    // @ts-expect-error statistics are omitted for restricted characters
    character.professions.fishing;
    // @ts-expect-error username is absent with identifier = 'username'
    const username: string = member.username;
    // @ts-expect-error lore is often absent
    const lore: string = item.lore;
}

async function invalidCalls(sdk: WynnSDK) {
    // @ts-expect-error invalid player identifier
    await sdk.player.getPlayersOnline('name');
    // @ts-expect-error invalid member identifier
    await sdk.guild.getGuild('guild', 'name');
    // @ts-expect-error invalid member identifier
    await sdk.guild.getGuildByPrefix('ANO', 'name');
    // @ts-expect-error invalid list identifier
    await sdk.guild.getGuildList('username');
    // @ts-expect-error username must be a string
    await sdk.player.getPlayer(42);
    // @ts-expect-error the character UUID is required
    await sdk.player.getPlayerCharacter('Salted');
    // @ts-expect-error concurrency must be a number
    await sdk.player.getHuntersInSameServer('Salted', { concurrency: '4' });
    // @ts-expect-error page must be a number
    await sdk.item.getItemList('1');
    // @ts-expect-error resultLimit must be a number
    await sdk.leaderboard.getLeaderboard('guildLevel', '10');
    // @ts-expect-error the query is required
    await sdk.search();
    // @ts-expect-error the list keyed by uuid has no uuid field
    (await sdk.guild.getGuildList('uuid'))['id'].uuid;
    // @ts-expect-error invalid member identifier
    await sdk.guild.getGuildByUuid('uuid', 'name');
    // @ts-expect-error camps cannot be filtered by level
    await sdk.map.getCamps(100);
    // @ts-expect-error level must be a number
    await sdk.map.getRaids('100');
    // @ts-expect-error invalid article type
    await sdk.news.getArticles('video');
    // @ts-expect-error fullResult returns an array
    const list: ItemListResponse = await sdk.item.searchItems({}, { fullResult: true });
    // @ts-expect-error unknown filter
    await sdk.item.searchRecipes({ tier: 'x' });
    // @ts-expect-error invalid grant type
    await sdk.oauth.exchangeToken({ grant_type: 'password', code: 'c', redirect_uri: 'r', client_id: 'i' });
    // @ts-expect-error only must be an array
    await sdk.search('idol', { only: 'players' });
    // @ts-expect-error character abilities are a flat array, not an AbilityMap
    const map: AbilityMap = await sdk.player.getPlayerCharacterAbilities('Salted', 'uuid');
}

function errors(e: unknown) {
    const error = new WynnApiError('message', { url: null, status: 404, body: {}, cause: e });
    new WynnApiError('message');
    // @ts-expect-error status must be a number
    new WynnApiError('message', { status: '404' });

    if (e instanceof WynnApiError) {
        const name: 'WynnApiError' = e.name;
        const url: string | null = e.url;
        const status: number | null = e.status;
        const body: unknown = e.body;
        const message: string = error.message;
    }
}

// Regression checks for overload resolution.
async function searchShapes(sdk: WynnSDK, uuid: string, flag: boolean, options: SearchOptions) {
    const r = await sdk.search('x');
    r.items?.map(i => i.displayName);
    r.players?.[uuid]?.username;
    const filtered = await sdk.search('x', { only: ['items'], limited: false });
    filtered.items?.map(i => i.displayName);

    const limited: SearchLimitedResponse = await sdk.search('x', { limited: true });
    limited.items?.map(name => name.toUpperCase());
    // @ts-expect-error limited results only hold names
    const full: SearchResponse = await sdk.search('x', { limited: true });

    const either: SearchResponse | SearchLimitedResponse = await sdk.search('x', { limited: flag });
    await sdk.search('x', options);
    // @ts-expect-error a non-literal flag can return either shape
    const narrowed: SearchResponse = await sdk.search('x', { limited: flag });
}

async function nonLiteralFlags(sdk: WynnSDK, flag: boolean, id: GuildListIdentifier) {
    const metadata: ItemMetadataResponse | ItemStaticMetadataResponse =
        await sdk.item.getItemMetadata({ static: flag });
    const items: ItemListResponse | ItemData[] = await sdk.item.searchItems({}, { fullResult: flag });
    const recipes: RecipeListResponse | RecipeData[] = await sdk.item.searchRecipes({}, { fullResult: flag });
    const guilds: GuildListByName | GuildListByUuid = await sdk.guild.getGuildList(id);

    const everyItem: ItemData[] = await sdk.item.searchItems({}, { page: 1, fullResult: true });
    const everyRecipe: RecipeData[] = await sdk.item.searchRecipes({}, { page: 1, fullResult: true });
}

export { searchShapes, nonLiteralFlags, constructors, methods, newMethods, responseShapes, newFields, invalidCalls, errors };
