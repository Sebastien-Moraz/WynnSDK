// Type definitions for wynnsdk

/**
 * Minimal fetch signature, self-contained so these types compile without the DOM
 * library or `@types/node`. `globalThis.fetch` satisfies it.
 */
export type FetchLike = (
    input: string,
    init?: {
        method?: string;
        headers?: Record<string, string>;
        /** A string, or a `URLSearchParams` for form-encoded requests. */
        body?: any;
        /** An `AbortSignal`. */
        signal?: any;
    }
) => Promise<{
    ok: boolean;
    status: number;
    statusText: string;
    headers: { get(name: string): string | null };
    text(): Promise<string>;
    json(): Promise<unknown>;
    body?: { cancel?(): Promise<void> } | null;
}>;

export interface WynnSDKOptions {
    /** Wynncraft API token (raises the rate limit from 50 to 120 requests/minute). */
    token?: string | null;
    /** Request timeout in milliseconds. Default: 15000. */
    timeout?: number;
    /** Maximum number of retries when the API answers 429. Default: 3. */
    maxRetries?: number;
    /**
     * Maximum delay in milliseconds before retrying a 429 response. Default: 120000.
     * If the API asks to wait longer, the 429 `WynnApiError` is thrown immediately instead of retrying.
     */
    maxRetryDelay?: number;
    /** Return a copy of cached data, so mutating it does not affect the cache. */
    clone?: boolean;
    /** Log every request with console.debug. Default: false. */
    debug?: boolean;
    /** Custom fetch implementation. Default: globalThis.fetch. */
    fetch?: FetchLike;
}

export default class WynnSDK {
    constructor(options?: WynnSDKOptions);
    constructor(token?: string | null, options?: Omit<WynnSDKOptions, 'token'>);

    player: PlayerController;
    guild: GuildController;
    item: ItemController;
    leaderboard: LeaderboardController;
    ability: AbilityController;
    aspect: AspectController;
    map: MapController;
    quest: QuestController;
    class: ClassController;
    news: NewsController;
    oauth: OAuthController;

    search(query: string, options?: { only?: SearchCategory[]; limited?: false }): Promise<SearchResponse>;
    search(query: string, options: { only?: SearchCategory[]; limited: true }): Promise<SearchLimitedResponse>;
    search(query: string, options?: SearchOptions): Promise<SearchResponse | SearchLimitedResponse>;
    clearCache(): void;
}

export { WynnSDK };

export class WynnApiError extends Error {
    constructor(
        message: string,
        details?: { url?: string | null; status?: number | null; body?: unknown; cause?: unknown }
    );
    name: 'WynnApiError';
    /** Requested URL. */
    url: string | null;
    /** HTTP status code, or null for network errors and timeouts. */
    status: number | null;
    /** Parsed JSON error body returned by the API, if any. */
    body: unknown;
}

/** `WynnApiError.body` of a 300 response, when a query matches several objects. */
export interface MultipleObjectsReturnedErrorBody {
    error: 'MultipleObjectsReturned';
    detail: string;
    code: 300;
    /** The matching candidates. */
    objects: Record<string, unknown>;
}

// ==========================================
// Controllers
// ==========================================

export type PlayerIdentifier = 'username' | 'uuid';
export type GuildListIdentifier = 'name' | 'uuid';

export interface PlayerController {
    getPlayer(usernameOrUUID: string): Promise<PlayerData>;
    getPlayerFullStats(usernameOrUUID: string): Promise<PlayerFullData>;
    getPlayerCharacters(usernameOrUUID: string): Promise<Record<string, PlayerCharacterShort>>;
    getPlayerCharacter(usernameOrUUID: string, characterUUID: string): Promise<CharacterData>;
    getPlayerCharacterAbilities(usernameOrUUID: string, characterUUID: string): Promise<AbilityNode[]>;
    getWhoami(): Promise<Record<string, WhoamiPlayer>>;
    getPlayersOnline(identifier?: PlayerIdentifier, server?: string | number | null): Promise<PlayersOnlineResponse>;
    getPlayerLocations(): Promise<PlayerLocation[]>;
    getHuntersInSameServer(usernameOrUUID: string, options?: { concurrency?: number }): Promise<HunterData[]>;
}

export interface GuildController {
    getGuild(guildName: string, identifier?: PlayerIdentifier): Promise<GuildData>;
    getGuildByPrefix(guildPrefix: string, identifier?: PlayerIdentifier): Promise<GuildData>;
    getGuildByUuid(guildUUID: string, identifier?: PlayerIdentifier): Promise<GuildData>;
    getGuildList(identifier?: 'name'): Promise<GuildListByName>;
    getGuildList(identifier: 'uuid'): Promise<GuildListByUuid>;
    getGuildList(identifier?: GuildListIdentifier): Promise<GuildList>;
    getGuildTerritoryList(): Promise<Record<string, GuildTerritory>>;
    getGuildSeasons(): Promise<Record<string, GuildSeason>>;
}

export interface ItemController {
    getItemList(page?: number): Promise<ItemListResponse>;
    getItemFullList(): Promise<ItemData[]>;
    searchItem(query: string): Promise<ItemData[]>;
    getItemMetadata(options?: { static?: false }): Promise<ItemMetadataResponse>;
    getItemMetadata(options: { static: true }): Promise<ItemStaticMetadataResponse>;
    getItemMetadata(options?: { static?: boolean }): Promise<ItemMetadataResponse | ItemStaticMetadataResponse>;
    searchItems(filters?: ItemSearchFilters, options?: { page?: number; fullResult?: false }): Promise<ItemListResponse>;
    searchItems(filters: ItemSearchFilters, options: { page?: number; fullResult: true }): Promise<ItemData[]>;
    searchItems(filters?: ItemSearchFilters, options?: { page?: number; fullResult?: boolean }): Promise<ItemListResponse | ItemData[]>;
    getRecipeList(page?: number): Promise<RecipeListResponse>;
    getRecipeFullList(): Promise<RecipeData[]>;
    searchRecipes(filters?: RecipeSearchFilters, options?: { page?: number; fullResult?: false }): Promise<RecipeListResponse>;
    searchRecipes(filters: RecipeSearchFilters, options: { page?: number; fullResult: true }): Promise<RecipeData[]>;
    searchRecipes(filters?: RecipeSearchFilters, options?: { page?: number; fullResult?: boolean }): Promise<RecipeListResponse | RecipeData[]>;
    getItemSets(): Promise<Record<string, ItemSetData>>;
}

export interface LeaderboardController {
    /** @param resultLimit Between 1 and 1000. Default: 100. */
    getLeaderboard(category: string, resultLimit?: number): Promise<Record<string, LeaderboardEntry>>;
    getLeaderboardCategories(): Promise<string[]>;
}

export interface AbilityController {
    getAbilityTree(className: string): Promise<AbilityTree>;
    getAbilityMap(className: string): Promise<AbilityMap>;
}

export interface AspectController {
    getAspectList(className: string): Promise<AspectData[]>;
}

export interface ClassController {
    getClassList(): Promise<Record<string, ClassShort>>;
    getClass(className: string): Promise<ClassData>;
}

export interface MapController {
    getMapMarkers(): Promise<MapMarker[]>;
    getWorldEvents(): Promise<WorldEvent[]>;
    /** The API rejects a level filter on camps. */
    getCamps(): Promise<MapCamp[]>;
    getRaids(level?: number | null): Promise<MapRaid[]>;
    getLootPools(level?: number | null): Promise<MapLootPool[]>;
    getGatheringNodes(): Promise<GatheringNode[]>;
    getTimeTrials(): Promise<TimeTrial[]>;
}

export interface QuestController {
    getQuestCount(): Promise<number>;
}

export interface NewsController {
    /** Legacy news endpoint; see `getArticles` for the Publisher API. */
    getNews(): Promise<NewsArticle[]>;
    getArticles(articleType: PublisherArticleType, page?: number): Promise<PublisherArticleListResponse>;
    getArticle(articleType: PublisherArticleType, pk: string | number): Promise<PublisherArticle>;
    searchArticles(
        articleType: PublisherArticleType,
        filters?: PublisherArticleSearchFilters,
        page?: number
    ): Promise<PublisherArticleListResponse>;
    /** Video URLs. */
    getVideos(): Promise<Record<string, string>>;
}

export interface OAuthController {
    getMe(): Promise<OAuthMeResponse>;
    exchangeToken(params: OAuthTokenExchangeRequest): Promise<OAuthTokenResponse>;
}

export interface HunterData extends PlayerFullData {
    character: CharacterData;
}

export interface ItemIcon {
    value: string | {
        id: string;
        name: string;
        customModelData?: number | { rangeDispatch: number[] };
    };
    format: string;
    name?: string; // Sometimes present (e.g. archetypes)
}

// ==========================================
// Search
// ==========================================

export interface SearchPlayer {
    username: string;
    rank: string;
    supportRank?: string | null;
    legacyRankColour?: LegacyRankColour | null;
    rankBadge?: string | null;
}

export interface SearchGuild {
    name: string;
    prefix: string;
    level: number;
    members: number;
    created: string;
    banner?: GuildBanner;
}

export type SearchCategory =
    | 'players'
    | 'guilds'
    | 'items'
    | 'guilds_prefix'
    | 'territories'
    | 'discoveries'
    | 'abilities'
    | 'aspects'
    | 'quests'
    | 'articles'
    | (string & {});

export interface SearchOptions {
    /** Restrict the search to these categories. */
    only?: SearchCategory[];
    /** Return only names (`string[]`) for each category. */
    limited?: boolean;
}

export interface SearchArticleResult {
    pk: number;
    type: 'blog' | 'event' | 'giveaway' | 'poll' | 'unknown';
    title: string;
    recap?: string;
    tags?: PublisherArticleTag[];
    publishedAt?: string;
}

/**
 * Result of a search without `limited: true`.
 * Every category is omitted when it has no result.
 */
export interface SearchResponse {
    query: string;
    players?: Record<string, SearchPlayer>; // key: player uuid
    guilds?: Record<string, SearchGuild>; // key: guild uuid
    guildsPrefix?: Record<string, SearchGuild>; // key: guild uuid
    items?: ItemData[];
    quests?: string[];
    territories?: Record<string, { start: number[]; end: number[] }>;
    discoveries?: Record<string, { start: number[]; end: number[] }>;
    abilities?: Record<string, AbilityTreeItem>;
    aspects?: AspectData[];
    articles?: SearchArticleResult[];
}

/**
 * Result of a search with `limited: true`: each category only holds names.
 * Every category is omitted when it has no result.
 */
export interface SearchLimitedResponse {
    query: string;
    players?: string[];
    guilds?: string[];
    guildsPrefix?: string[];
    items?: string[];
    quests?: string[];
    territories?: string[];
    discoveries?: string[];
    abilities?: string[];
    aspects?: string[];
    articles?: string[];
}

// ==========================================
// Players
// ==========================================

export interface LegacyRankColour {
    main: string;
    sub: string;
}

export interface WhoamiPlayer {
    username: string;
    online: boolean;
    nickname: string | null;
    rank: string;
    supportRank: string | null;
    shortenedRank: string | null;
    legacyRankColour: LegacyRankColour | null;
    rankBadge: string | null;
}

export interface PlayersOnlineResponse {
    total: number;
    /** Keyed by username or uuid depending on the requested `identifier` ('username' | 'uuid'). */
    players: Record<string, string>;
}

export interface PlayerLocationEntity {
    uuid: string;
    name: string;
    nickname: string | null;
    character: string;
    server: string | null;
    x: number;
    y: number;
    z: number;
}

export interface PlayerLocation extends PlayerLocationEntity {
    friends: PlayerLocationEntity[];
    party: PlayerLocationEntity[];
    guild: PlayerLocationEntity[];
}

export interface PlayerGuild {
    uuid: string;
    name: string;
    prefix: string;
    rank: string;
    rankStars: string;
}

export interface ActivityStats {
    total: number;
    list: Record<string, number>;
}

export interface RaidStats {
    damageTaken: number;
    damageDealt: number;
    healthHealed: number;
    deaths: number;
    buffsTaken: number;
    gambitsUsed: number;
}

export interface PvpStats {
    kills: number | null;
    deaths: number | null;
}

export interface TimeTrialProgress {
    total: number;
    list: Record<string, { medals?: number; bestTime?: number | null }>;
}

export interface GlobalData {
    contentCompletion: number;
    wars: number;
    totalLevel: number;
    mobsKilled: number;
    chestsFound: number;
    dungeons: ActivityStats;
    raids: ActivityStats;
    worldEvents: number;
    lootruns: number;
    caves: number;
    completedQuests: number;
    raidStats?: RaidStats | null;
    pvp?: PvpStats;
    guildRaids?: ActivityStats;
    currentGuildRaids?: ActivityStats;
    timeTrials?: TimeTrialProgress;
    playtime?: number;
}

export interface PlayerRestrictions {
    mainAccess?: boolean;
    onlineStatus?: boolean;
    guildHistoryAccess?: boolean;
    characterDataAccess?: boolean;
    characterBuildAccess?: boolean;
    characterListAccess?: boolean;
    huntedCharacterAccess?: boolean;
}

export interface PlayerData {
    username: string;
    online: boolean;
    server: string | null;
    activeCharacter: string | null;
    nickname: string | null;
    uuid: string;
    rank: string;
    rankBadge: string | null;
    legacyRankColour: LegacyRankColour | null;
    shortenedRank: string | null;
    supportRank: string | null;
    veteran: boolean | null;
    lastJoin: string;
    ranking: Record<string, number>;
    previousRanking: Record<string, number>;
    guild: PlayerGuild | null;
    guildHistory: string[];
    firstJoin: string;
    playtime: number;
    globalData: GlobalData;
    featuredStats: Record<string, string | number>;
    wallpaper: string;
    avatar: string;
    restrictions: PlayerRestrictions;
    activeCosmetics?: Record<string, unknown> | null;
}

export interface PlayerCharacterShort {
    type: string;
    reskin: string | null;
    nickname: string | null;
    level: number;
    xp: number;
    xpPercent: number;
    totalLevel: number;
    gamemode: string[];
    meta?: { died?: boolean };
}

export interface SkillPoints {
    strength?: number;
    dexterity?: number;
    intelligence?: number;
    defense?: number;
    defence?: number;
    agility?: number;
}

export interface ProfessionDetail {
    level: number;
    xpPercent: number;
}

export interface Professions {
    fishing: ProfessionDetail;
    woodcutting: ProfessionDetail;
    mining: ProfessionDetail;
    farming: ProfessionDetail;
    scribing: ProfessionDetail;
    jeweling: ProfessionDetail;
    alchemism: ProfessionDetail;
    cooking: ProfessionDetail;
    weaponsmithing: ProfessionDetail;
    tailoring: ProfessionDetail;
    woodworking: ProfessionDetail;
    armouring: ProfessionDetail;
}

/** Statistics are omitted for characters with restricted access. */
export interface CharacterData extends PlayerCharacterShort {
    preEconomy?: any | null;
    contentCompletion?: number;
    wars?: number;
    playtime?: number;
    mobsKilled?: number;
    chestsFound?: number;
    itemsIdentified?: number | null;
    blocksWalked?: number;
    logins?: number;
    deaths?: number | null;
    discoveries?: number;
    pvp?: PvpStats;
    skillPoints?: SkillPoints;
    professions?: Professions;
    dungeons?: ActivityStats;
    raids?: ActivityStats;
    worldEvents?: number;
    lootruns?: number;
    caves?: number;
    timeTrials?: TimeTrialProgress;
    quests?: string[];
    removedStat?: any[];
    restrictions?: PlayerRestrictions;
}

export interface PlayerFullData extends PlayerData {
    characters: Record<string, CharacterData>;
}

// ==========================================
// Guilds
// ==========================================

export interface GuildMember {
    /** Absent when the guild is requested with `identifier = 'uuid'` (the uuid is the record key). */
    uuid?: string;
    /** Absent when the guild is requested with `identifier = 'username'` (the username is the record key). */
    username?: string;
    legacyName?: string;
    online: boolean;
    server?: string | null;
    lastJoin: string | null;
    contributed: number;
    contributionRank: number;
    joined: string;
    rank?: string;
    supportRank?: string | null;
    shortenedRank?: string | null;
    legacyRankColour?: LegacyRankColour | null;
    rankBadge?: string | null;
    globalData?: GlobalData;
    weekly?: {
        completed?: boolean;
        streak?: number;
    };
    restrictions?: Record<string, boolean>;
}

export interface GuildBanner {
    base: string;
    tier: number;
    structure: string;
    layers: { color?: string; colour?: string; pattern: string }[];
}

export interface GuildData {
    uuid: string;
    name: string;
    prefix: string;
    level: number;
    xpPercent: number;
    territories: number;
    wars: number;
    raids: number;
    created: string;
    members: {
        total: number;
        owner: Record<string, GuildMember>;
        chief: Record<string, GuildMember>;
        strategist: Record<string, GuildMember>;
        captain: Record<string, GuildMember>;
        recruiter: Record<string, GuildMember>;
        recruit: Record<string, GuildMember>;
    };
    online: number;
    banner: GuildBanner;
    seasonRanks: Record<string, { rating: number; finalTerritories: number }>;
    ranking?: Record<string, number>;
}

/** Guild list keyed by guild name (`identifier = 'name'`). */
export type GuildListByName = Record<string, { uuid: string; prefix: string }>;

/** Guild list keyed by guild uuid (`identifier = 'uuid'`). */
export type GuildListByUuid = Record<string, { name: string; prefix: string }>;

export type GuildList = GuildListByName | GuildListByUuid;

export interface TerritoryResource {
    type: string;
    generation: number;
    baseGeneration?: number;
    stored: number;
    limit: number;
}

export interface GuildTerritory {
    guild: {
        uuid: string;
        name: string;
        prefix: string;
        /** Name of the guild's headquarters territory. */
        hq?: string;
    };
    acquired: string;
    location: {
        start: number[];
        end: number[];
    };
    /** Whether this territory is the guild's headquarters. */
    hq?: boolean;
    resources?: TerritoryResource[];
    /** Names of the connected territories. */
    links?: string[];
    treasury?: string;
    defences?: string;
}

export interface GuildSeasonReward {
    condition: {
        type: 'SR' | 'LEADERBOARD_POSITION' | (string & {});
        value: number;
    };
    type: string;
    value: number | string | null;
    expires: string | null;
}

export interface GuildSeason {
    /** Sent by the live API. */
    startDate?: string | null;
    /** Documented name of `startDate`. */
    initDate?: string | null;
    endDate?: string | null;
    territoryHoldingSrPerHour: number;
    srPerWar: number;
    ratingRewards: GuildSeasonReward[];
    leaderboardRewards: GuildSeasonReward[];
}

// ==========================================
// Items
// ==========================================

export interface ItemData {
    displayName: string;
    internalName: string;
    type: string;
    subType?: string;
    icon: ItemIcon;
    emblem?: string;
    tier?: string;
    attackSpeed?: string;
    averageDps?: number;
    restriction?: string;
    dropRestriction?: string;
    gathering?: string;
    set?: string;
    chances?: Record<string, number>;
    elements?: string[];
    requirements?: {
        level?: number;
        classRequirement?: string;
        strength?: number;
        dexterity?: number;
        intelligence?: number;
        defence?: number;
        agility?: number;
        skills?: string[];
        quest?: string;
    };
    majorIds?: Record<string, string>;
    powderSlots?: number;
    lore?: string;
    identifications?: Record<string, any>;
    base?: Record<string, any>;
    droppedBy?: { name: string; coords: number[] | number[][] | boolean | null }[];
    dropMeta?: {
        name?: string;
        type: string | string[];
        coordinates?: number[];
        event?: string;
    };
    identified?: boolean;
    sets?: string[];
}

export interface PaginationController {
    count: number;
    current_count: number;
    pages: number;
    prev: number | null;
    current: number;
    next: number | null;
}

export interface ItemListResponse {
    controller: PaginationController;
    results: ItemData[];
}

export interface ItemSearchFilters {
    query?: string | null;
    type?: string | string[];
    tier?: string | string[];
    attackSpeed?: string | string[];
    /** A level, or a `[min, max]` range. */
    levelRange?: number | number[];
    professions?: string | string[];
    identifications?: string | string[];
    majorIds?: string | string[];
}

export interface ItemMetadataResponse {
    filters: Record<string, any>;
    static: Record<string, number>;
}

/** Each category maps a name to its numeric id. */
export interface ItemStaticMetadataResponse {
    attackSpeed: Record<string, number>;
    crafting?: Record<string, number>;
    emblem: Record<string, number>;
    gathering: Record<string, number>;
    identifications: Record<string, number>;
    majorIds: Record<string, number>;
    set: Record<string, number>;
    subType: Record<string, number>;
    tier: Record<string, number>;
    type: Record<string, number>;
}

export interface ItemSetData {
    internalName: string;
    /** Keyed by the number of equipped parts. */
    bonuses: Record<string, { major: string[]; minor: Record<string, number | string> }>;
    parts: string[];
}

export interface IntegerRange {
    minimum: number;
    maximum: number;
}

export interface RecipeSprite {
    name: string;
    format: string;
    value: {
        id: string;
        name: string;
        customModelData?: number | { rangeDispatch: number[] };
    };
}

export interface RecipeData {
    internalName: string;
    type: string;
    skill: string;
    level: IntegerRange;
    durability?: IntegerRange;
    duration?: IntegerRange;
    basicDuration?: IntegerRange;
    healthOrDamage: IntegerRange;
    materials: { item: string; amount: number }[];
    sprites: Record<string, RecipeSprite>;
    xp: number;
}

export interface RecipeListResponse {
    controller: PaginationController;
    results: RecipeData[];
}

/** Numeric filters take a value, or a `[min, max]` range. */
export interface RecipeSearchFilters {
    query?: string | string[];
    type?: string | string[];
    skill?: string | string[];
    materials?: string | string[];
    xp?: number | number[];
    level?: number | number[];
    durability?: number | number[];
    healthOrDamage?: number | number[];
    duration?: number | number[];
    basicDuration?: number | number[];
}

// ==========================================
// Leaderboard
// ==========================================

export interface LeaderboardEntry {
    name: string;
    uuid: string;
    metaScore?: number;
    prefix?: string;
    score?: number;
    metadata?: Record<string, any>;
    banner?: GuildBanner;
    // Guild leaderboards
    level?: number;
    xp?: number;
    territories?: number;
    wars?: number;
    created?: string;
    // Player leaderboards
    previousRanking?: number;
    rank?: string;
    supportRank?: string | null;
    legacyRankColour?: LegacyRankColour | null;
    rankBadge?: string | null;
    restricted?: boolean;
    shortenedRank?: string;
    // Character leaderboards
    characterUuid?: string;
    characterType?: string;
    characterData?: CharacterData;
}

// ==========================================
// Abilities
// ==========================================

export interface AbilityNodeMeta {
    page: number;
    icon: ItemIcon | string;
    id?: string;
}

export interface AbilityNode {
    type: "ability" | "connector";
    coordinates: { x: number; y: number };
    meta: AbilityNodeMeta;
    family: string[];
}

export interface AbilityMap {
    [page: string]: AbilityNode[];
}

export interface ArchetypeData {
    name: string;
    description: string;
    shortDescription: string;
    icon: ItemIcon;
    slot: number;
}

export interface AbilityTreeItem {
    name: string;
    icon: ItemIcon;
    slot: number;
    coordinates: { x: number; y: number };
    description: string[];
    requirements: Record<string, number | unknown[] | Record<string, unknown>>;
    links: string[] | null;
    locks?: string[] | null;
    page: number;
}

export interface AbilityTree {
    archetypes: Record<string, ArchetypeData>;
    pages: Record<string, Record<string, AbilityTreeItem>>;
}

// ==========================================
// Classes & Aspects
// ==========================================

export interface AspectTier {
    threshold: number;
    description: string[];
}

export interface AspectData {
    name: string;
    internalName: string;
    icon: ItemIcon;
    rarity: string;
    requiredClass: string;
    tiers: Record<string, AspectTier>;
}

export interface ClassShort {
    name: string;
    overallDifficulty: number;
}

export interface ClassArchetype {
    name: string;
    difficulty: number;
    max: number;
    icon: string;
    damage: number;
    defence: number;
    range: number;
    speed: number;
}

export interface ClassData {
    id: string;
    name: string;
    lore: string;
    overallDifficulty: number;
    overallMax: number;
    archetypes: Record<string, ClassArchetype>;
}

// ==========================================
// Map & News
// ==========================================

export interface MapMarker {
    name: string;
    icon: string;
    x: string | number;
    y: string | number;
    z: string | number;
}

export interface Coordinates3D {
    x: number;
    y: number;
    z: number;
}

export interface MapRequirement {
    type: string;
    value: number | string;
}

export interface WorldEvent {
    name: string;
    internalName: string;
    lore: string;
    difficulty: string | null;
    level: number | null;
    length: string | null;
    /** Reward names keyed by level. */
    rewardPerLevel: Record<string, string[]> | null;
    requirements: MapRequirement[] | null;
    location: {
        event: Coordinates3D | null;
        spawn: Coordinates3D | null;
        reward: Coordinates3D | null;
        radius: number | null;
        spawnRadius: number | null;
    }[];
    schedule: string | null;
}

export interface LootPoolReward {
    name: string;
    type: 'ASPECT' | 'CURRENCY' | 'INGREDIENT' | 'ITEM' | 'TOME' | 'WARD' | (string & {});
    amount: number;
    always: boolean;
    tier?: string | null;
    shiny?: boolean;
}

export interface MapContent {
    name: string;
    internalName: string;
    lore: string | null;
    difficulty: string | null;
    level: number | null;
    length: string | null;
    requirements: MapRequirement[] | null;
    location: Coordinates3D | null;
    rewards: LootPoolReward[];
}

export interface MapCamp extends MapContent {
    type: 'CAMP';
}

export interface MapRaid extends MapContent {
    type: 'RAID';
}

export interface MapLootPool {
    name: string;
    internalName: string;
    type: 'CAMP' | 'RAID';
    rewards: LootPoolReward[];
}

export interface GatheringNode extends Coordinates3D {
    angle: number;
    type: 'NODE' | 'WALL' | 'CORNER';
    resource: string;
    level: number;
}

export interface NumberRange {
    min: number;
    max: number;
}

export interface TimeTrialMedal {
    name: string;
    requiredTime: number | null;
    experience: number;
    emeralds: NumberRange;
    chests: {
        amount: NumberRange;
        items: { name: string; type: string; amount: number; tier: string | number | null }[];
    }[];
}

export interface TimeTrial {
    name: string;
    internalName: string;
    type: 'TIME_TRIAL';
    subtitle: string | null;
    lore: string[];
    difficulty: string | null;
    level: number | null;
    length: string | null;
    region: string | null;
    requirements: MapRequirement[];
    location: Coordinates3D | null;
    mounts: string[];
    timeLimit: number | null;
    checkpoints: number;
    medals: TimeTrialMedal[];
    rewards: {
        daily: {
            experience: number;
            emeralds: NumberRange;
            traits: { trait: string; limit: number | null }[];
        };
        content: string[];
    };
}

export type PublisherArticleType = 'blog' | 'event' | 'giveaway' | 'article' | 'poll';

export type PublisherArticleTag = 'hotfix' | 'update' | 'announcement' | 'event';

export interface PublisherArticleSummary {
    pk: number;
    type: PublisherArticleType;
    title: string;
    tags: PublisherArticleTag[];
    recap: string;
    banner: string;
    banner_zoom: boolean;
    visible: boolean;
    pinned: boolean;
    has_content: boolean;
    start_date: string;
    end_date: string | null;
    published_at: string;
}

export interface PublisherPollRequirement {
    type: 'highest_level' | 'account_age' | 'content_completion' | (string & {});
    subType: string;
    value: number;
}

export interface PublisherPollQuestion {
    question: string;
    answers: Record<string, string>;
    override: boolean;
    requirements: PublisherPollRequirement[];
}

export interface PublisherArticle {
    id: number;
    type: PublisherArticleType;
    title: string;
    tags: PublisherArticleTag[];
    recap: string;
    banner: string;
    banner_zoom: boolean;
    content: {
        id: string;
        type: string;
        focus: boolean;
        content: string | PublisherPollQuestion;
        discord: boolean;
        website: boolean;
    }[];
    created_by: string;
    destination: string;
    published: boolean;
    pinned: boolean;
    visible: boolean;
    likes: number;
    start_date: string;
    end_date: string | null;
    published_at: string;
    discord_messages: Record<string, string>;
    discord_recap: boolean;
    allow_discord: boolean;
    require_discord: boolean;
    require_clan: boolean;
    // Polls only
    poll_settings?: PublisherPollRequirement[];
    poll_public?: boolean;
    votes?: { total: number } | null;
}

export interface PublisherArticleListResponse {
    controller: PaginationController;
    results: Record<string, PublisherArticleSummary>;
}

export interface PublisherArticleSearchFilters {
    query?: string;
    tags?: PublisherArticleTag[];
}

export interface NewsArticle {
    title: string;
    date: string;
    forumThread: string;
    author: string;
    content: string;
    comments: string;
}

// ==========================================
// OAuth
// ==========================================

export interface OAuthProfile {
    username: string;
    primary: boolean;
    rank: string;
    supportRank: string | null;
    shortenedRank: string;
    legacyRankColour: LegacyRankColour;
    rankBadge: string;
    accessRules: Record<string, string>;
}

export interface OAuthMeResponse {
    application: {
        client_id: string;
        scopes: string[];
    };
    profiles: Record<string, OAuthProfile>;
}

export interface OAuthTokenExchangeRequest {
    grant_type: 'authorization_code';
    code: string;
    redirect_uri: string;
    client_id: string;
    client_secret?: string;
    code_verifier?: string;
}

export interface OAuthTokenResponse {
    access_token: string;
    token_type: 'bearer';
    scope: string;
}
