import { useEffect, useLayoutEffect, useState, useMemo, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { FiExternalLink, FiList, FiPlay, FiShare2, FiVolumeX } from 'react-icons/fi'
import type { TvShow } from "../../../services/apiTypes"
import styles from '../../../App.module.css'
import useShows from '../hooks/useShows'
import { getReleaseCountdown, parseReleaseDate } from '../../show/utils/show'
import FilterButton from '../../../components/common/FilterButton'
import { useAppContext } from '../../../state/AppContext'
import useGenreFilter from '../../../hooks/useGenreFilter'
import GenreSelect from '../../../components/common/GenreSelect'
import LibraryStatusBanner from '../../../components/common/LibraryStatusBanner'
import useRecentReleases from '../hooks/useRecentReleases'
import recentStyles from '../components/RecentReleasesSection.module.css'
import type { RecentGroup } from '../hooks/useRecentReleases'
import AddToListModal from '../../show/components/AddToListModal'

type UpcomingFilter = 'continue' | 'all' | 'recent'

const upcomingFilters: Array<{ key: UpcomingFilter; label: string; tooltip: string }> = [
    { key: 'continue', label: 'Continue', tooltip: 'Upcoming episodes only for shows you\'ve already started watching at least 1 episode.' },
    { key: 'all', label: 'All', tooltip: 'All tracked shows with a future episode date, including ones you haven\'t started yet.' },
    { key: 'recent', label: 'Recent', tooltip: 'Episodes that aired in the last 4 weeks across all your shows.' },
]

function UpcomingCard({ show, onClick, onMute }: { show: TvShow; onClick: (show: TvShow) => void; onMute: (showId: string) => void }) {
    const episode = show.nextAiringEpisode
    const countdown = getReleaseCountdown(show)
    const isToday = countdown === 'Today'

    const currentYear = new Date().getFullYear()
    const airDate = parseReleaseDate(episode!.releaseDate)
    const displayReleaseDate = airDate.getFullYear() === currentYear
        ? airDate.toLocaleDateString('en-UK', { weekday: 'short', month: 'short', day: 'numeric' })
        : airDate.toLocaleDateString('en-UK', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

    const [sheetOpen, setSheetOpen] = useState(false)
    const [listModalOpen, setListModalOpen] = useState(false)
    const [titleCopied, setTitleCopied] = useState(false)
    const [muteConfirm, setMuteConfirm] = useState(false)
    const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const didLongPress = useRef(false)
    const touchOrigin = useRef<{ x: number; y: number } | null>(null)

    const startLongPress = (clientX?: number, clientY?: number) => {
        didLongPress.current = false
        touchOrigin.current = clientX != null && clientY != null ? { x: clientX, y: clientY } : null
        longPressTimer.current = setTimeout(() => {
            didLongPress.current = true
            setSheetOpen(true)
            if(navigator.vibrate) navigator.vibrate(20)
        }, 500)
    }

    const cancelLongPress = () => {
        if(longPressTimer.current) clearTimeout(longPressTimer.current)
        touchOrigin.current = null
    }

    const onTouchMove = (e: React.TouchEvent) => {
        const origin = touchOrigin.current
        const touch = e.touches[0]
        if(!origin || !touch) return
        if(Math.abs(touch.clientX - origin.x) > 10 || Math.abs(touch.clientY - origin.y) > 10) {
            cancelLongPress()
        }
    }

    const showUrl = `${window.location.origin}/show/${encodeURIComponent(show.id)}`

    async function handleShare() {
        try {
            if(navigator.share) {
                await navigator.share({ title: show.title, text: show.title, url: showUrl })
            } else {
                await navigator.clipboard.writeText(showUrl)
            }
        } catch {
            // user cancelled
        }
        setSheetOpen(false)
    }

    async function handleCopyTitle() {
        try {
            await navigator.clipboard.writeText(show.title)
            setTitleCopied(true)
            window.setTimeout(() => setTitleCopied(false), 1500)
        } catch {
            // clipboard unavailable
        }
    }

    const buildYtUrl = () => `vnd.youtube://results?search_query=${encodeURIComponent(`${show.title} tv show official trailer`)}`
    const buildRtUrl = () => `https://www.rottentomatoes.com/search?search=${encodeURIComponent(show.title)}`

    return (
        <>
            <Link
                to={`/show/${encodeURIComponent(show.id)}`}
                className={styles.upcomingCard}
                onMouseDown={(e) => startLongPress(e.clientX, e.clientY)}
                onMouseUp={cancelLongPress}
                onMouseLeave={cancelLongPress}
                onTouchStart={(e) => {
                    const touch = e.touches[0]
                    startLongPress(touch?.clientX, touch?.clientY)
                }}
                onTouchMove={onTouchMove}
                onTouchEnd={cancelLongPress}
                onTouchCancel={cancelLongPress}
                onContextMenu={(e) => e.preventDefault()}
                onClick={(e) => {
                    if(didLongPress.current) { e.preventDefault(); return }
                    if(!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                        e.preventDefault()
                        onClick(show)
                    }
                }}
            >
                <div className={styles.upcomingCardPoster}>
                    {show.posterUrl
                        ? <img src={show.posterUrl} alt={show.title} className={styles.showCardImage} />
                        : <div className={styles.upcomingPosterPlaceholder} />}
                </div>
                <div className={styles.upcomingCardInfo}>
                    <strong className={styles.upcomingTitle}>{show.title}</strong>
                    <span>S{episode?.season} E{episode?.episode} · {episode?.title}</span>
                    {displayReleaseDate && (
                        <span className={styles.upcomingNetwork}>{displayReleaseDate}</span>
                    )}
                </div>
                <div className={`${styles.upcomingCountdown} ${isToday ? styles.upcomingCountdownToday : ''}`}>
                    {isToday ? '🟣 Today' : countdown}
                </div>
            </Link>

            {sheetOpen && createPortal(
                <>
                    <div
                        className={styles.modalOverlay}
                        style={{ alignItems: 'flex-end', padding: 0 }}
                        onClick={() => { setSheetOpen(false); setMuteConfirm(false) }}
                    />
                    <div className={styles.ytActionSheet} role="dialog" aria-label={`Actions for ${show.title}`}>
                        <div className={styles.ytActionSheetHandle} />
                        <div className={styles.ytActionSheetTitleRow}>
                            <button
                                className={styles.ytActionSheetTitle}
                                type="button"
                                title="Click to copy title"
                                onClick={() => { void handleCopyTitle() }}
                            >
                                {show.title}{titleCopied ? ' ✓' : ''}
                            </button>
                            <button
                                className={styles.ytActionSheetIconBtn}
                                type="button"
                                title="Share"
                                aria-label="Share"
                                onClick={() => { void handleShare() }}
                            >
                                <FiShare2 size={16} aria-hidden />
                            </button>
                            <a
                                className={styles.ytActionSheetIconBtn}
                                href={showUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open in new tab"
                                aria-label="Open in new tab"
                                onClick={() => setSheetOpen(false)}
                            >
                                <FiExternalLink size={16} aria-hidden />
                            </a>
                        </div>
                        <button
                            className={styles.ytActionSheetItem}
                            type="button"
                            onClick={() => { setSheetOpen(false); setListModalOpen(true) }}
                        >
                            <FiList size={18} aria-hidden />
                            Add to list
                        </button>
                        <a
                            className={styles.ytActionSheetItem}
                            href={buildYtUrl()}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setSheetOpen(false)}
                        >
                            <FiPlay size={18} aria-hidden />
                            YT
                        </a>
                        <a
                            className={styles.ytActionSheetItem}
                            href={buildRtUrl()}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setSheetOpen(false)}
                        >
                            <span aria-hidden style={{ width: 18, display: 'inline-flex', justifyContent: 'center' }}>🍅</span>
                            RT
                        </a>
                        {!muteConfirm ? (
                            <button
                                className={styles.ytActionSheetItem}
                                type="button"
                                onClick={() => setMuteConfirm(true)}
                            >
                                <FiVolumeX size={18} aria-hidden />
                                Mute — hide from Upcoming
                            </button>
                        ) : (
                            <button
                                className={styles.ytActionSheetItem}
                                type="button"
                                style={{ color: 'var(--accent)' }}
                                onClick={() => { setSheetOpen(false); setMuteConfirm(false); onMute(show.id) }}
                            >
                                <FiVolumeX size={18} aria-hidden />
                                Confirm mute
                            </button>
                        )}
                        <button
                            className={styles.ytActionSheetItem}
                            type="button"
                            onClick={() => { setSheetOpen(false); setMuteConfirm(false) }}
                            style={{ color: 'var(--text)', opacity: 0.6 }}
                        >
                            Cancel
                        </button>
                    </div>
                </>,
                document.body,
            )}

            {listModalOpen && createPortal(
                <AddToListModal show={show} onClose={() => setListModalOpen(false)} />,
                document.body,
            )}
        </>
    )
}

function RecentCard({ item, onClick }: { item: RecentGroup['items'][0]; onClick: (showId: string) => void }) {
    const d = new Date(item.airDate)
    const airDate = d.toLocaleDateString('en-UK', { weekday: 'short', day: 'numeric', month: 'short' })

    return (
        <button type="button" className={recentStyles.recentCard} onClick={() => onClick(item.showId)}>
            <div className={recentStyles.recentPoster}>
                {item.posterUrl
                    ? <img src={item.posterUrl} alt={item.showTitle} className={styles.showCardImage} />
                    : <div className={recentStyles.recentPosterPlaceholder} />}
            </div>
            <div className={recentStyles.recentInfo}>
                <strong className={recentStyles.recentTitle}>{item.showTitle}</strong>
                <span className={recentStyles.recentEp}>S{item.season} E{item.episode}{item.episodeTitle ? ` · ${item.episodeTitle}` : ''}</span>
                <span className={recentStyles.recentDate}>{airDate}</span>
            </div>
        </button>
    )
}

export default function UpcomingPage() {
    const navigate = useNavigate()
    const [searchParams, setSearchParams] = useSearchParams()
    const { shows, loading, error, retry } = useShows('upcoming')
    const { settings, muteShow } = useAppContext()
    const viewMode = settings?.defaultUpcomingView ?? 'list'
    const [genre, setGenre] = useState(() => sessionStorage.getItem('upcoming_genre') ?? '')
    useEffect(() => {
        sessionStorage.setItem('upcoming_genre', genre)
    }, [genre])

    const filter = (searchParams.get('filter') as UpcomingFilter | null) ?? 'continue'
    const isRecent = filter === 'recent'

    const recentGroups = useRecentReleases(isRecent)

    const filteredShows = useMemo(() => {
        const base = filter === 'continue'
            ? shows.filter((s) => (s.episodesWatched ?? 0) > 0)
            : shows
        return base.filter((s) => !s.isUpcomingMuted)
    }, [shows, filter])

    const { genres, counts, loading: genresLoading, filter: filterByGenre } = useGenreFilter(filteredShows)
    const visibleShows = filterByGenre('', genre)

    useLayoutEffect(() => {
        if(loading || (genre && genresLoading)) {
            return
        }

        const savedScroll = sessionStorage.getItem('upcoming_scroll')
        if(savedScroll === null) {
            return
        }

        sessionStorage.removeItem('upcoming_scroll')
        const scrollTop = Number(savedScroll)
        if(Number.isFinite(scrollTop)) {
            window.scrollTo({ top: scrollTop, behavior: 'instant' as ScrollBehavior })
        }
    }, [loading, genresLoading, visibleShows, genre])

    function openShow(show: TvShow) {
        sessionStorage.setItem('upcoming_scroll', String(window.scrollY))
        navigate(`/show/${encodeURIComponent(show.id)}`)
    }

    function openShowById(showId: string) {
        navigate(`/show/${encodeURIComponent(showId)}`)
    }

    const calendarGroups = useMemo(() => {
        const groups: Record<string, TvShow[]> = {}
        for(const show of visibleShows) {
            const episode = show.nextAiringEpisode
            if(!episode?.releaseDate) continue
            const date = parseReleaseDate(episode.releaseDate)
            const today = new Date()
            const todayKey = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
            const dateKeyValue = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
            const dayOffset = Math.round((dateKeyValue - todayKey) / (1000 * 60 * 60 * 24))
            const dateKey = dayOffset === 0
                ? 'Today'
                : dayOffset === 1
                    ? 'Tomorrow'
                    : date.toLocaleDateString('en-UK', { weekday: 'long', month: 'long', day: 'numeric' })
            if(!groups[dateKey]) groups[dateKey] = []
            groups[dateKey].push(show)
        }
        return Object.entries(groups)
    }, [visibleShows])

    function setFilter(next: UpcomingFilter) {
        const params = new URLSearchParams(searchParams)
        if(next === 'continue') {
            params.delete('filter')
        } else {
            params.set('filter', next)
        }
        setSearchParams(params)
    }

    if(loading) {
        return <main className={styles.mainPanel}><LibraryStatusBanner /><div className={styles.loadingBar} /></main>
    }
    if(error) {
        return <main className={styles.mainPanel}><LibraryStatusBanner /><div className={styles.emptyState} role="alert"><p>Could not load shows: {error}</p><button className={styles.secondaryButton} type="button" onClick={() => void retry()}>Try again</button></div></main>
    }

    return (
        <main className={styles.mainPanel}>
            <LibraryStatusBanner />
            <section className={styles.tabContent}>
                <div className={styles.watchingToolbar} style={{ justifyContent: 'center' }}>
                    <div className={styles.sortControls}>
                        {upcomingFilters.map((f) => (
                            <FilterButton
                                key={f.key}
                                label={f.label}
                                active={filter === f.key}
                                tooltip={f.tooltip}
                                onClick={() => setFilter(f.key)}
                            />
                        ))}
                        {!isRecent && (
                            <GenreSelect genres={genres} counts={counts} loading={genresLoading} value={genre} onChange={setGenre} />
                        )}
                    </div>
                </div>

                {isRecent ? (
                    recentGroups.loading ? (
                        <div className={styles.loadingBar} />
                    ) : recentGroups.error ? (
                        <div className={styles.emptyState} role="alert">Could not load recent episodes.</div>
                    ) : recentGroups.groups.length === 0 ? (
                        <div className={styles.emptyState}>
                            No episodes aired recently.
                        </div>
                    ) : (
                        <div className={styles.calendarContainer}>
                            {recentGroups.groups.map((group) => (
                                <div key={group.label} className={styles.calendarDateGroup}>
                                    <div className={styles.calendarDateHeader}>
                                        <span>{group.label}</span>
                                        <span className={styles.calendarCountBadge}>{group.items.length} episode{group.items.length > 1 ? 's' : ''}</span>
                                    </div>
                                    <div className={recentStyles.recentList}>
                                        {group.items.map((item) => (
                                            <RecentCard key={`${item.showId}-${item.season}-${item.episode}`} item={item} onClick={openShowById} />
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )
                ) : genre && genresLoading && visibleShows.length === 0 ? (
                    <div className={styles.loadingBar} />
                ) : visibleShows.length === 0 ? (
                    <div className={styles.emptyState}>
                        {filter === 'continue'
                            ? 'No upcoming episodes for shows you\'re watching. Switch to All to see everything.'
                            : 'No upcoming releases yet. Add shows to track future episodes.'}
                    </div>
                ) : viewMode === 'list' ? (
                    <div className={styles.upcomingGrid}>
                        {visibleShows.map((show) => (
                            <UpcomingCard key={show.id} show={show} onClick={openShow} onMute={muteShow} />
                        ))}
                    </div>
                ) : (
                    <div className={styles.calendarContainer}>
                        {calendarGroups.map(([dateTitle, dateShows]) => (
                            <div key={dateTitle} className={styles.calendarDateGroup}>
                                <div className={styles.calendarDateHeader}>
                                    <span>🗓️ {dateTitle}</span>
                                    <span className={styles.calendarCountBadge}>{dateShows.length} release{dateShows.length > 1 ? 's' : ''}</span>
                                </div>
                                <div className={styles.upcomingGrid}>
                                    {dateShows.map((show) => (
                                        <UpcomingCard key={show.id} show={show} onClick={openShow} onMute={muteShow} />
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </main>
    )
}
