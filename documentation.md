## API Documentation

API methods return **Promises** and must be used with `await` or `.then()`. `clearCache()` is synchronous.

### Initialization

```javascript
import WynnSDK from 'wynnsdk';          // or: import { WynnSDK } from 'wynnsdk';

// Without token (50 requests / minute per bucket)
const sdk = new WynnSDK();

// With token (120 requests / minute per bucket)
const sdk = new WynnSDK('YOUR_API_TOKEN');

// With options
const sdk = new WynnSDK({
	token: 'YOUR_API_TOKEN',
	timeout: 10000,
	debug: true,
});

// Token + options
const sdk = new WynnSDK('YOUR_API_TOKEN', { timeout: 5000 });
```

| Option | Default | Description |
|--------|---------|-------------|
| `token` | none | API token. |
| `timeout` | `15000` | Request timeout in ms. |
| `maxRetries` | `3` | Maximum retries when the API answers 429. |
| `maxRetryDelay` | `120000` | Maximum wait in ms before a 429 retry. If the API asks to wait longer, the 429 `WynnApiError` is thrown immediately instead of waiting and retrying. |
| `clone` | `true` | Return a copy of the response data. Set to `false` to skip copying large payloads such as `getItemFullList()`; do not mutate the returned objects in that case. |
| `debug` | `false` | Log every request with `console.debug`. |
| `fetch` | `globalThis.fetch` | Custom `fetch` implementation. |

Each `WynnSDK` instance has its **own** token, cache and rate limiter. You can safely create one instance per user / token.

### How to get an API token

Log in at [https://wynncraft.com/account/dashboard?section=dev](https://wynncraft.com/account/dashboard?section=dev) and click **Generate Token**. Then pass the token to the SDK constructor. Never commit your token: load it from an environment variable (`new WynnSDK(process.env.WYNN_TOKEN)`). The SDK validates the token on construction and keeps it private.

### Error handling

Failed requests throw a `WynnApiError`:

```javascript
import WynnSDK, { WynnApiError } from 'wynnsdk';

try {
	await sdk.player.getPlayer('UnknownPlayer');
} catch (e) {
	if (e instanceof WynnApiError && e.status === 404) {
		console.log('Player not found');
	}
}
```

| Property | Description |
|----------|-------------|
| `status` | HTTP status code, or `null` for network errors / timeouts |
| `url`    | Requested URL |
| `body`   | Parsed JSON error body returned by the API (if any) |

Player and guild lookups that match several results fail with HTTP `300 MultipleObjectsReturned`. The candidates are in `e.body.objects`:

```javascript
try {
	await sdk.player.getPlayer('AmbiguousName');
} catch (e) {
	if (e instanceof WynnApiError && e.status === 300) {
		console.log(e.body.objects);
	}
}
```

Invalid arguments (unknown `identifier`, out-of-range `resultLimit`, …) throw a `TypeError` before any request is made. This includes URL parameters that are empty strings, `.` or `..` dot segments, or contain invalid Unicode surrogates.

### Caching

Responses are cached in memory according to the `Cache-Control` header returned by the API, except:

* `getPlayerLocations()` is always cached for 15 seconds.
* `getWhoami()` is never cached.

By default, returned objects are copies that you can safely modify (see the `clone` option). Use `sdk.clearCache()` to empty the cache.

### Global Search

* `sdk.search(query, { only, limited } = {})`: Performs a global search (e.g., "Idol", "Ragni", "Forgotten Library"). Categories without result are omitted from the response.
  * `only`: array of category names to restrict the search to.
  * `limited`: boolean.

---

### Players (`sdk.player`)

* `getPlayer(usernameOrUUID)`: Retrieves basic player data.
* `getPlayerFullStats(usernameOrUUID)`: Retrieves full player statistics.
* `getPlayerCharacters(usernameOrUUID)`: Lists all characters (classes) of a player.
* `getPlayerCharacter(usernameOrUUID, characterUUID)`: Retrieves data for a specific character.
* `getPlayerCharacterAbilities(usernameOrUUID, characterUUID)`: Returns the character's unlocked ability nodes (a flat array).
* `getWhoami()`: Returns the players connected from your public IP address. Sends `POST /v3/player/whoami` and is never cached. The API answers 403 if no eligible player is online from your IP address.
* `getPlayersOnline(identifier = "username", server = null)`: Lists online players (`identifier`: `"username"` or `"uuid"`; optionally on a specific `server`, given as a string or a number, e.g., `"EU1"`).
* `getPlayerLocations()`: Retrieves the locations of the players connected from your public IP address, with their guild, party, and friends. Cached for 15 seconds.
* `getHuntersInSameServer(usernameOrUUID, { concurrency = 5 } = {})`: Finds players in "Hunted" mode on the same server as the targeted player, who must be connected from your public IP address. *(Warning: consumes many API requests.)*
  * `concurrency` sets how many players are processed in parallel.
  * Usernames are matched case-insensitively.
  * Per-player 403 and 404 responses are ignored; authentication, rate limit and network errors are propagated.
  * Throws an `Error` if the target player is not found on a server.

---

### Guilds (`sdk.guild`)

* `getGuild(guildName, identifier = "username")`: Guild information via its exact name (`identifier`: `"username"` or `"uuid"`).
* `getGuildByPrefix(guildPrefix, identifier = "username")`: Guild information via its prefix (e.g., "FGL").
* `getGuildByUuid(guildUUID, identifier = "username")`: Guild information via its UUID (`identifier`: `"username"` or `"uuid"`).
* `getGuildList(identifier = "name")`: Complete list of all guilds (`identifier`: `"name"` or `"uuid"`). With `"uuid"`, each value is `{ name, prefix }`.
* `getGuildSeasons()`: Retrieves guild season data.
* `getGuildTerritoryList()`: List of all territories controlled by guilds.

---

### Items & Recipes (`sdk.item`)

* `getItemList(page = 1)`: Retrieves the item database (paginated).
* `getItemFullList()`: Retrieves the complete list of items at once.
* `searchItem(query)`: Searches items by name.
* `searchItems(filters, { page, fullResult } = {})`: Searches items with a `filters` object. Returns one page (default 1), or all results with `fullResult: true` (`page` is then ignored).
* `getItemMetadata({ static } = {})`: Retrieves all possible item metadata (`static: true` requests the static metadata).
* `getItemSets()`: Retrieves the item sets.
* `getRecipeList(page = 1)`: Retrieves the recipe database (paginated).
* `getRecipeFullList()`: Retrieves the complete list of recipes at once.
* `searchRecipes(filters, { page, fullResult } = {})`: Searches recipes with a `filters` object, with the same pagination options as `searchItems()`.

---

### Leaderboards (`sdk.leaderboard`)

* `getLeaderboardCategories()`: Lists available leaderboard categories.
* `getLeaderboard(category, resultLimit = 100)`: Retrieves the leaderboard for a category (`resultLimit` between 1 and 1000).

---

### Abilities (`sdk.ability`)

* `getAbilityTree(className)`: Retrieves the ability tree of a class (e.g., "warrior", "mage").
* `getAbilityMap(className)`: Retrieves the ability map (node layout) of a class.

---

### Aspects (`sdk.aspect`)

* `getAspectList(className)`: Lists all aspects of a class.

---

### Classes (`sdk.class`)

* `getClassList()`: Lists all classes with short data.
* `getClass(className)`: Retrieves all data for a class.

---

### Map (`sdk.map`)

* `getMapMarkers()`: Lists all map location markers.
* `getWorldEvents()`: Retrieves world events.
* `getCamps()`: Retrieves camps.
* `getRaids(level = null)`: Retrieves raids, optionally filtered by `level` (positive integer).
* `getLootPools(level = null)`: Retrieves loot pools, optionally filtered by `level` (positive integer).
* `getGatheringNodes()`: Retrieves gathering nodes.
* `getTimeTrials()`: Retrieves time trials.

---

### Quests (`sdk.quest`)

* `getQuestCount()`: Returns the number of quests (a `number`).

---

### News & Publisher (`sdk.news`)

`articleType` is one of `"blog"`, `"event"`, `"giveaway"`, `"article"` or `"poll"`.

* `getArticles(articleType, page = 1)`: Lists the articles of a type (paginated).
* `getArticle(articleType, pk)`: Retrieves one article by its primary key.
* `searchArticles(articleType, filters = {}, page = 1)`: Searches the articles of a type.
* `getVideos()`: Retrieves videos.
* `getNews()`: **Legacy** news endpoint (`GET /latest-news`): retrieves the latest news.

---

### OAuth2 (`sdk.oauth`)

* `getMe()`: Retrieves the profile of the authenticated user.
* `exchangeToken(params)`: Exchanges an authorization code for an access token. `params` are sent as `application/x-www-form-urlencoded`.
  * Required: `grant_type`, `code`, `redirect_uri`, `client_id`.
  * Optional: `client_secret`, `code_verifier` (PKCE). Other properties are ignored.
