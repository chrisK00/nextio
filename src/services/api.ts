import { type Settings, type LibraryResponse, type LibraryTvShowDetails, type SearchResults, type Season, type TvShow } from "./apiTypes"

export const emptySearchResults: SearchResults = {
	tvShows: [],
	movies: [],
}

export function normalizeSearchResults(results?: Partial<SearchResults> | null): SearchResults {
	return {
		tvShows: results?.tvShows ?? [],
		movies: results?.movies ?? [],
	}
}

export function normalizeId(id: string): string {
	if(id.startsWith('tv:')) {
		return id.slice(3);
	}

	if(id.startsWith('movie:')) {
		return id.slice(6);
	}

	return id;
}

function mapSearchItem(result: Record<string, unknown>): TvShow {
	const mediaType = String(result.mediaType ?? result.MediaType ?? result['mediaType'] ?? 'tv') as 'tv' | 'movie'
	const title = String(result.title ?? result.Title ?? result.name ?? result.Name ?? 'Untitled')
	const id = String(result.id ?? result.Id ?? title)
	const posterPath = String(result.posterUrl ?? result.PosterUrl ?? result.poster_path ?? result.PosterPath ?? '')
	const releaseDate = String(result.releaseDate ?? result.ReleaseDate ?? '');
	const status = String(result.status ?? result.Status ?? '');
	const rawVoteAverage = result.voteAverage ?? result.VoteAverage ?? result.vote_average;
	const voteAverage = typeof rawVoteAverage === 'number' ? rawVoteAverage : undefined;
	const rawGenres = result.genres ?? result.Genres;
	const genres = Array.isArray(rawGenres)
		? rawGenres.map((genre) => typeof genre === 'string' ? genre : String((genre as Record<string, unknown>).name ?? '')).filter(Boolean)
		: undefined;
	const rawVoteCount = result.voteCount ?? result.VoteCount ?? result.vote_count;
	const voteCount = typeof rawVoteCount === 'number' ? rawVoteCount : undefined;
	const rawRuntime = result.runtime ?? result.Runtime;
	const runtime = typeof rawRuntime === 'number' ? rawRuntime : undefined;
	const rawContentRating = result.contentRating ?? result.ContentRating;
	const contentRating = typeof rawContentRating === 'string' && rawContentRating.trim() ? rawContentRating.trim() : undefined;
	const rawCast = result.cast ?? result.Cast;
	const cast = Array.isArray(rawCast)
		? rawCast.map((c: any) => ({
			id: Number(c.id ?? c.Id),
			name: String(c.name ?? c.Name ?? ''),
			character: c.character ?? c.Character ? String(c.character ?? c.Character) : undefined,
			profileUrl: c.profileUrl ?? c.ProfileUrl ? String(c.profileUrl ?? c.ProfileUrl) : undefined,
			order: Number(c.order ?? c.Order ?? 0)
		})).filter((c: any) => c.name)
		: undefined;
	const rawDirectors = result.directors ?? result.Directors;
	const directors = Array.isArray(rawDirectors)
		? rawDirectors.map((d: any) => String(d)).filter(Boolean)
		: undefined;

	return {
		id: `${mediaType}:${id}`,
		title,
		mediaType,
		status: status,
		episodesWatched: 0,
		episodesTotal: 1,
		releaseDate: releaseDate || undefined,
		description: String(result.description ?? result.Description ?? `Search result for ${title}`),
		posterUrl: posterPath.startsWith('http') ? posterPath : (posterPath ? `https://image.tmdb.org/t/p/w500${posterPath}` : undefined),
		voteAverage,
		genres,
		voteCount,
		runtime,
		contentRating,
		cast,
		directors,
	}
}

export async function searchShows(query: string, includeAdult: boolean = false): Promise<SearchResults> {
	const trimmed = query.toLowerCase().trim()
	if(!trimmed) {
		return emptySearchResults
	}

	const params = new URLSearchParams({
		query: trimmed,
		includeAdult: String(includeAdult),
	})

	try {
		const response = await fetch(`${API_BASE}/search?${params.toString()}`)
		const data = await response.json()

		if(!data) {
			return emptySearchResults
		}

		const tvShows = Array.isArray(data.tvShows) ? data.tvShows.map((item: unknown) => mapSearchItem(item as Record<string, unknown>)) : []
		const movies = Array.isArray(data.movies) ? data.movies.map((item: unknown) => mapSearchItem(item as Record<string, unknown>)) : []
		return normalizeSearchResults({ tvShows, movies })
	} catch {
		return emptySearchResults
	}
}

export async function getShowDetails(imdbId: string): Promise<TvShow | null> {
	const [mediaType, rawId] = imdbId.includes(':') ? imdbId.split(':', 2) : ['tv', imdbId]
	const cacheKey = `${mediaType}:${rawId}`
	const cached = cachedShowDetails.get(cacheKey)
	if(cached && cached.expiresAt > Date.now()) {
		return cached.show
	}

	const pendingRequest = showDetailsRequests.get(cacheKey)
	if(pendingRequest) {
		return pendingRequest
	}

	const request = (async (): Promise<TvShow | null> => {
		try {
			const response = await fetch(`${API_BASE}/search/${encodeURIComponent(mediaType)}/${encodeURIComponent(rawId)}`)
			const data = await response.json()

			if(!data) {
				return null
			}

			return mapSearchItem(data as Record<string, unknown>)
		} catch {
			return null
		}
	})()
	showDetailsRequests.set(cacheKey, request)

	try {
		const show = await request
		if(show) {
			cachedShowDetails.set(cacheKey, { show, expiresAt: Date.now() + CACHE_TTL_MS })
			trimOldestCacheEntries(cachedShowDetails, MAX_CACHED_SHOW_DETAILS)
		}
		return show
	} finally {
		if(showDetailsRequests.get(cacheKey) === request) {
			showDetailsRequests.delete(cacheKey)
		}
	}
}

type TmdbSeasonEpisode = { episodeNumber: number; name: string; airDate?: string }
type TmdbSeason = { seasonNumber: number; name: string; episodes: TmdbSeasonEpisode[] }

const CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_CACHED_SHOW_DETAILS = 1
const MAX_CACHED_SEASON_SHOWS = 1
const cachedShowDetails = new Map<string, { show: TvShow; expiresAt: number }>()
const showDetailsRequests = new Map<string, Promise<TvShow | null>>()
const cachedSeasons = new Map<string, { seasons: Season[]; expiresAt: number }>()
const seasonRequests = new Map<string, Promise<Season[]>>()

function trimOldestCacheEntries<T>(cache: Map<string, T>, maxEntries: number) {
	while(cache.size > maxEntries) {
		const oldestKey = cache.keys().next().value
		if(oldestKey === undefined) {
			return
		}
		cache.delete(oldestKey)
	}
}

export async function getShowSeasons(showId: string): Promise<Season[]> {
	const cached = cachedSeasons.get(showId)
	if(cached && cached.expiresAt > Date.now()) {
		return cached.seasons;
	}

	const pendingRequest = seasonRequests.get(showId)
	if(pendingRequest) {
		return pendingRequest
	}

	const request = (async (): Promise<Season[]> => {
		try {
			const [, rawId] = showId.includes(':') ? showId.split(':', 2) : ['tv', showId];
			const res = await fetch(`${API_BASE}/search/tv/${encodeURIComponent(rawId)}/seasons`);
			if(!res.ok) return [];
			const data = await res.json() as TmdbSeason[];
			return data.map((s) => ({
				season: s.seasonNumber,
				episodes: s.episodes.map((e) => ({
					id: `${showId}-${s.seasonNumber}-${e.episodeNumber}`,
					season: s.seasonNumber,
					episode: e.episodeNumber,
					title: e.name,
					airDate: e.airDate,
					watched: false,
				})),
			}));
		} catch {
			return [];
		}
	})()
	seasonRequests.set(showId, request)

	try {
		const seasons = await request
		if(seasons.length > 0) {
			cachedSeasons.set(showId, { seasons, expiresAt: Date.now() + CACHE_TTL_MS })
			trimOldestCacheEntries(cachedSeasons, MAX_CACHED_SEASON_SHOWS)
		}
		return seasons
	} finally {
		if(seasonRequests.get(showId) === request) {
			seasonRequests.delete(showId)
		}
	}
}

export async function prefetchShowDetails(showId: string): Promise<void> {
	await Promise.all([getShowDetails(showId), getShowSeasons(showId)])
}
export async function clearLibraryProgress(showId: string): Promise<void> {
	await fetchWithAuth(`/library/tv/${encodeURIComponent(showId)}/episodes`, { method: 'DELETE' })
}

export async function setUpcomingMuted(showId: string, muted: boolean): Promise<void> {
	await fetchWithAuth(`/library/tv/${encodeURIComponent(showId)}/mute`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ muted }),
	})
}

/** Fetch episode overview/description on demand (only called when modal opens). */
export async function getEpisodeDetail(showId: string, season: number, episode: number): Promise<import('./apiTypes').EpisodeDetail> {
	try {
		const [, rawId] = showId.includes(':') ? showId.split(':', 2) : ['tv', showId]
		const res = await fetch(`${API_BASE}/search/tv/${encodeURIComponent(rawId)}/season/${season}/episode/${episode}`)
		if(!res.ok) return { overview: '' }
		const data = await res.json() as {
			overview?: string
			voteAverage?: number
			voteCount?: number
			runtime?: number
			stillPath?: string
		}
		return {
			overview: data.overview ?? '',
			voteAverage: data.voteAverage,
			voteCount: data.voteCount,
			runtime: data.runtime,
			stillPath: data.stillPath,
		}
	} catch(err) {
		return { overview: `FETCH ERROR: ${String(err)}` }
	}
}

export async function getAppSettings(): Promise<Settings> {
	const saved = localStorage.getItem('settings')
	if(saved) {
		try {
			return JSON.parse(saved) as Settings
		} catch {
			// fallback
		}
	}
	return Promise.resolve({
		notificationsEnabled: true,
		darkMode: false,
		nsfwEnabled: false,
		defaultUpcomingView: 'list',
		preferredGenres: ['Drama', 'Sci-Fi', 'Mystery'],
	})
}

export async function saveAppSettings(settings: Settings): Promise<Settings> {
	// Settings are currently client-only; persist to localStorage for now.
	localStorage.setItem('settings', JSON.stringify(settings))
	return Promise.resolve(settings)
}

export async function getRecentEpisodes(days: number): Promise<import('./apiTypes').RecentEpisodeItem[]> {
	try {
		const res = await fetchWithAuth(`/library/tv/recent?days=${days}`)
		if(!res.ok) return []
		return res.json()
	} catch {
		return []
	}
}

export async function getLibrary<T>(mediaType: string, status?: string): Promise<LibraryResponse<T>> {
	return retryAfterDelay(async () => {
		const params = status ? `?${new URLSearchParams({ status }).toString()}` : ''
		const res = await fetchWithAuth(`/library/${mediaType}${params}`)
		if(!res.ok) {
			throw new Error(await getResponseError(res))
		}
		return normalizeLibrary(await res.json())
	}, (library) => library.items.length === 0)
}

export async function getLibraryTvShow(id: string): Promise<LibraryTvShowDetails | null> {
	try {
		const res = await fetchWithAuth(`/library/tv/${encodeURIComponent(id)}`)
		if(!res.ok) return null
		return await res.json() as LibraryTvShowDetails
	} catch {
		return null
	}
}

function normalizeLibrary<T>(data: unknown): LibraryResponse<T> {
	const payload = data as Partial<LibraryResponse<T>> | null
	return {
		items: Array.isArray(payload?.items) ? payload!.items.filter(x => x) : [],
		length: Number.isInteger(payload?.length) ? payload!.length! : 0,
	}
}

export async function addLibraryTvShow(show: TvShow): Promise<void> {
	await fetchWithAuth('/library/tv', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			id: show.id,
			title: show.title,
			posterUrl: show.posterUrl,
			mediaType: show.mediaType ?? 'tv',
			releaseDate: show.releaseDate,
		}),
	})
}

export async function addLibraryMovie(movie: TvShow): Promise<void> {
	await fetchWithAuth('/library/movies', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			id: movie.id,
			title: movie.title,
			posterUrl: movie.posterUrl,
			description: movie.description,
			mediaType: movie.mediaType ?? 'movie',
			releaseDate: movie.releaseDate,
		}),
	})
}

export async function removeLibraryTvShow(id: string): Promise<void> {
	await fetchWithAuth(`/library/tv/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function removeLibraryMovie(id: string): Promise<void> {
	await fetchWithAuth(`/library/movies/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function setLibraryMovieWatched(id: string, watched: boolean): Promise<void> {
	await fetchWithAuth(`/library/movies/${encodeURIComponent(normalizeId(id))}/watched`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ watched }),
	})
}

/** Toggle (or set) a single episode's watched state. */
export async function setLibraryEpisodeWatched(showId: string, season: number, episode: number, watched?: boolean): Promise<void> {
	await fetchWithAuth(`/library/tv/${encodeURIComponent(showId)}/episodes`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ season, episode, watched: watched ?? null }),
	})
}

/** Mark multiple episodes watched/unwatched in a single request (bulk endpoint). */
export async function setLibraryEpisodesWatchedBulk(
	showId: string,
	episodes: Array<{ season: number; episode: number; watched: boolean }>,
): Promise<void> {
	await fetchWithAuth(`/library/tv/${encodeURIComponent(showId)}/episodes/batch`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ episodes }),
	})
}

export async function getLibraryStats(): Promise<import('./apiTypes').LibraryStats> {
	const res = await fetchWithAuth('/stats/library')
	if(!res.ok) throw new Error(await res.text())
	return res.json() as Promise<import('./apiTypes').LibraryStats>
}

export async function triggerBackup(): Promise<{ success: boolean; backupFile: string }> {
	const res = await fetchWithDiagnostics('/stats/backup', { method: 'POST' })
	if(!res.ok) throw new Error(await res.text())
	return res.json()
}

export async function getTrendingShows(includeAdult: boolean = false): Promise<SearchResults> {
	try {
		const response = await fetch(`${API_BASE}/search/trending?${new URLSearchParams({ includeAdult: String(includeAdult) })}`)
		if(!response.ok) return emptySearchResults
		const data = await response.json() as Partial<SearchResults>
		return normalizeSearchResults({
			tvShows: Array.isArray(data.tvShows) ? data.tvShows.map((item) => mapSearchItem(item as unknown as Record<string, unknown>)) : [],
			movies: Array.isArray(data.movies) ? data.movies.map((item) => mapSearchItem(item as unknown as Record<string, unknown>)) : [],
		})
	} catch {
		return emptySearchResults
	}
}

const EXPORT_REMINDER_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000

export function hasRecentLibraryExport(lastExportAt?: string | null): boolean {
	if(!lastExportAt) return false
	return Date.now() - Date.parse(lastExportAt) < EXPORT_REMINDER_INTERVAL_MS
}

export async function recordLibraryExport(): Promise<void> {
	await fetchWithAuth('/auth/library-export', { method: 'POST' })
}

export async function getLastLibraryExport(): Promise<string | null | undefined> {
	try {
		const response = await fetchWithAuth('/auth/library-export')
		if(!response.ok) return undefined
		return (await response.json() as { lastExportAt?: string | null }).lastExportAt ?? null
	} catch {
		return undefined
	}
}

export async function getBackups(): Promise<import('./apiTypes').BackupInfo[]> {
	const res = await fetchWithDiagnostics('/stats/backups')
	if(!res.ok) return []
	return res.json()
}

export async function getUserLists(mediaType?: string): Promise<import('./apiTypes').UserList[]> {
	const query = mediaType ? `?mediaType=${encodeURIComponent(mediaType)}` : ''
	return retryAfterDelay(async () => {
		const res = await fetchWithAuth(`/library/lists${query}`)
		if(!res.ok) {
			throw new Error(await getResponseError(res))
		}
		return res.json()
	}, (lists) => lists.length === 0)
}

export async function getUserList(id: string): Promise<import('./apiTypes').UserList> {
	const res = await fetchWithAuth(`/library/lists/${encodeURIComponent(id)}`)
	if(!res.ok) throw new Error(await res.text())
	return res.json()
}

export async function createUserList(name: string, description?: string, mediaType: 'tv' | 'movie' = 'tv'): Promise<import('./apiTypes').UserList> {
	const res = await fetchWithAuth('/library/lists', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ name, description, mediaType }),
	})
	if(!res.ok) throw new Error(await res.text())
	return res.json()
}

export async function updateUserList(id: string, name: string, description?: string): Promise<import('./apiTypes').UserList> {
	const res = await fetchWithAuth(`/library/lists/${encodeURIComponent(id)}`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ name, description }),
	})
	if(!res.ok) throw new Error(await res.text())
	return res.json()
}

export async function deleteUserList(id: string): Promise<void> {
	await fetchWithAuth(`/library/lists/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function addListItem(listId: string, item: { itemId: string; title: string; posterUrl?: string; releaseDate?: string }): Promise<import('./apiTypes').UserList> {
	const res = await fetchWithAuth(`/library/lists/${encodeURIComponent(listId)}/items`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(item),
	})
	if(!res.ok) throw new Error(await res.text())
	return res.json()
}

export async function removeListItem(listId: string, itemId: string): Promise<import('./apiTypes').UserList> {
	const res = await fetchWithAuth(`/library/lists/${encodeURIComponent(listId)}/items/${encodeURIComponent(itemId)}`, {
		method: 'DELETE',
	})
	if(!res.ok) throw new Error(await res.text())
	return res.json()
}

export async function syncLibrary(): Promise<import('./apiTypes').LibrarySyncResponse> {
	const res = await fetchWithDiagnostics('/library/sync', { method: 'POST' })
	if(!res.ok) throw new Error(await getResponseError(res))
	return res.json() as Promise<import('./apiTypes').LibrarySyncResponse>
}

export async function unlockDiagnostics(password: string): Promise<void> {
	const res = await fetchWithAuth('/auth/diagnostics/unlock', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ password }),
	})
	if(!res.ok) throw new Error(res.status === 401 ? 'Invalid password' : await getResponseError(res))
	const data = await res.json() as { token: string }
	localStorage.setItem('diagnosticsToken', data.token)
}

export function hasDiagnosticsUnlock(): boolean {
	return Boolean(localStorage.getItem('diagnosticsToken'))
}

export function clearDiagnosticsUnlock(): void {
	localStorage.removeItem('diagnosticsToken')
}

export async function getServerLogs(): Promise<import('./apiTypes').ServerLogEntry[]> {
	const res = await fetchWithDiagnostics('/stats/logs?count=200')
	if(!res.ok) throw new Error(await getResponseError(res))
	return res.json()
}

type AuthResponse = {
	token: string
	expiresInSeconds: number
	refreshToken?: string | null
}

export class AuthExpiredError extends Error {
	constructor() {
		super('Your session has expired')
		this.name = 'AuthExpiredError'
	}
}

const API_BASE = `${import.meta.env.VITE_API_BASE_URL}/api`;

async function retryAfterDelay<T>(request: () => Promise<T>, shouldRetry: (result: T) => boolean = () => false): Promise<T> {
	let result: T
	try {
		result = await request()
	} catch {
		await new Promise<void>((resolve) => window.setTimeout(resolve, 1000))
		return request()
	}

	if(!shouldRetry(result)) {
		return result
	}

	await new Promise<void>((resolve) => window.setTimeout(resolve, 1000))
	return request()
}

async function getResponseError(response: Response): Promise<string> {
	const detail = await response.text()
	if(!detail) return `Request failed (${response.status})`
	try {
		const body = JSON.parse(detail) as { title?: unknown; detail?: unknown; message?: unknown; error?: unknown }
		for(const value of [body.title, body.detail, body.message, body.error]) {
			if(typeof value === 'string' && value.trim()) return value
		}
	} catch {
		// Use the raw response body for non-JSON errors.
	}
	return detail
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
	const res = await fetch(`${API_BASE}${path}`, {
		method: 'POST',
		credentials: 'include',
		headers: {
			'Content-Type': 'application/json',
			'X-Return-RefreshToken': 'true',
		},
		body: JSON.stringify(body),
	})

	if(!res.ok) throw new Error(await res.text())
	return res.json()
}

export async function authRegister(username: string, password: string): Promise<AuthResponse> {
	const generation = authRequestGeneration
	const response = await postJson<AuthResponse>('/auth/register', { username, password })
	if(generation !== authRequestGeneration) throw new Error('Authentication request was superseded.')
	return response
}

export async function authLogin(username: string, password: string): Promise<AuthResponse> {
	const generation = authRequestGeneration
	const response = await postJson<AuthResponse>('/auth/login', { username, password })
	if(generation !== authRequestGeneration) throw new Error('Authentication request was superseded.')
	return response
}

export async function authLogout(): Promise<void> {
	const refreshToken = localStorage.getItem('refreshToken')
	await fetch(`${API_BASE}/auth/logout`, {
		method: 'POST',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ refreshToken }),
	})
}

type RefreshFlight = {
	generation: number
	promise: Promise<AuthResponse | null>
}

let authRequestGeneration = 0
let refreshInFlight: RefreshFlight | null = null

export function invalidateAuthRequests(): void {
	authRequestGeneration++
	refreshInFlight = null
}

function refreshAccessToken(): Promise<AuthResponse | null> {
	const generation = authRequestGeneration
	if(!refreshInFlight || refreshInFlight.generation !== generation) {
		const request = (async () => {
			const refreshToken = localStorage.getItem('refreshToken')
			const response = await fetch(`${API_BASE}/auth/refresh`, {
				method: 'POST',
				credentials: 'include',
				headers: {
					'Content-Type': 'application/json',
					'X-Return-RefreshToken': 'true',
				},
				body: JSON.stringify({ refreshToken }),
			})
			if(generation !== authRequestGeneration) return null
			if(response.status === 401 || response.status === 403) {
				localStorage.removeItem('token')
				localStorage.removeItem('refreshToken')
				window.dispatchEvent(new Event('nextio:auth-expired'))
				return null
			}
			if(!response.ok) throw new Error(`Token refresh failed with status ${response.status}`)

			const data = await response.json() as AuthResponse
			if(generation !== authRequestGeneration) return null
			localStorage.setItem('token', data.token)
			if(data.refreshToken) {
				localStorage.setItem('refreshToken', data.refreshToken)
			}
			return data
		})()
		const promise = request.finally(() => {
			if(refreshInFlight?.generation === generation) refreshInFlight = null
		})
		refreshInFlight = { generation, promise }
	}

	return refreshInFlight.promise
}

export async function fetchWithAuth(path: string, opts: RequestInit = {}): Promise<Response> {
	const generation = authRequestGeneration
	const token = localStorage.getItem('token')
	const headers = new Headers(opts.headers || {})
	if(token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`)

	const fetchOpts: RequestInit = { credentials: 'include', ...opts, headers }
	const url = path.startsWith('http') ? path : `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`
	const res = await fetch(url, fetchOpts)

	if(res.status === 401 && generation === authRequestGeneration) {
		const data = await refreshAccessToken()
		if(data) {
			const retryHeaders = new Headers(opts.headers || {})
			if(!retryHeaders.has('Authorization')) retryHeaders.set('Authorization', `Bearer ${data.token}`)
			return fetch(url, { ...opts, credentials: 'include', headers: retryHeaders })
		}
	}

	return res
}

async function fetchWithDiagnostics(path: string, opts: RequestInit = {}): Promise<Response> {
	const diagnosticsToken = localStorage.getItem('diagnosticsToken')
	const headers = new Headers(opts.headers || {})
	if(diagnosticsToken) headers.set('Authorization', `Bearer ${diagnosticsToken}`)
	return fetchWithAuth(path, { ...opts, headers })
}

export async function getProtectedTest(): Promise<void> {
	const res = await fetchWithAuth('/test/auth')
	if(res.status === 401) throw new AuthExpiredError()
	if(!res.ok) throw new Error(await res.text())
}
