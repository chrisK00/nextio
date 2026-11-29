import { useState, useRef, useCallback, useEffect } from 'react'
import * as api from '../../../services/api'
import type { TvShow, Season, Episode, EpisodeDetail } from "../../../services/apiTypes"
import SeasonHeader from './SeasonHeader'
import styles from '../../../App.module.css'

const episodeAirDateFormatter = new Intl.DateTimeFormat('sv-SE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
})

function formatEpisodeAirDate(airDate: string): string {
    const date = new Date(`${airDate.slice(0, 10)}T00:00:00Z`)
    return Number.isNaN(date.getTime()) ? airDate : episodeAirDateFormatter.format(date)
}

type ShowSeasonsProps = {
    showId: string
    seasons: Season[]
    onToggleEpisode: (showId: string, season: number, episode: number) => void
    onRefetch?: () => Promise<TvShow | null>
    onOptimisticUpdate: (seasonNum: number, episodeNums: number[], watched: boolean) => void
    /** Prevents marking episodes on unfollowed shows. */
    isTracked?: boolean
}

function formatRuntime(minutes: number): string {
    if(minutes >= 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
    return `${minutes}m`
}

function formatCompactVoteCount(value: number): string {
    if(value >= 1000000) return `${(value / 1000000).toFixed(1).replace('.0', '')}m`
    if(value >= 1000) return `${(value / 1000).toFixed(1).replace('.0', '')}k`
    return `${value}`
}

function formatRelativeDate(airDate: string): string {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const air = new Date(`${airDate.slice(0, 10)}T00:00:00Z`)
    const diffDays = Math.round((air.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

    if(diffDays === 0) return 'Today'
    if(diffDays === 1) return 'Tomorrow'
    if(diffDays === -1) return 'Yesterday'
    if(diffDays > 0) {
        if(diffDays < 7) return `In ${diffDays} days`
        if(diffDays < 14) return 'In 1 week'
        if(diffDays < 30) return `In ${Math.floor(diffDays / 7)} weeks`
        if(diffDays < 60) return 'In 1 month'
        if(diffDays < 365) return `In ${Math.floor(diffDays / 30)} months`
        return `In ${Math.floor(diffDays / 365)} year${Math.floor(diffDays / 365) === 1 ? '' : 's'}`
    }
    const ago = Math.abs(diffDays)
    if(ago < 7) return `${ago} days ago`
    if(ago < 14) return '1 week ago'
    if(ago < 30) return `${Math.floor(ago / 7)} weeks ago`
    if(ago < 60) return '1 month ago'
    if(ago < 365) return `${Math.floor(ago / 30)} months ago`
    return `${Math.floor(ago / 365)} year${Math.floor(ago / 365) === 1 ? '' : 's'} ago`
}

/** Modal shown when user long-presses an episode button. Fetches description on demand. */
function EpisodeDescriptionModal({ ep, showId, onClose }: { ep: Episode; showId: string; onClose: () => void }) {
    const [detail, setDetail] = useState<EpisodeDetail | null>(null)
    const [showRelativeDate, setShowRelativeDate] = useState(false)

    useEffect(() => {
        let cancelled = false
        api.getEpisodeDetail(showId, ep.season, ep.episode).then((d) => {
            if(!cancelled) setDetail(d)
        })
        return () => { cancelled = true }
    }, [showId, ep.season, ep.episode])

    const airDateFormatted = ep.airDate ? formatEpisodeAirDate(ep.airDate) : null

    return (
        <div className={styles.modalOverlay} onClick={onClose}>
            <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                {detail?.stillPath && (
                    <img
                        src={detail.stillPath}
                        alt=""
                        style={{ width: '100%', maxHeight: '110px', objectFit: 'cover', objectPosition: 'center top', borderRadius: '8px', marginBottom: '14px', display: 'block' }}
                    />
                )}
                <div style={{ marginBottom: '4px' }}>
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--accent)' }}>
                        S{ep.season} E{ep.episode}
                    </span>
                </div>
                <strong style={{ fontSize: '1.05rem', display: 'block', marginBottom: '10px', lineHeight: 1.3, color: 'color-mix(in srgb, var(--text-h) 75%, var(--text))', fontWeight: 700 }}>{ep.title}</strong>
                {airDateFormatted && (
                    <button
                        type="button"
                        className={styles.episodeDetailDate}
                        onClick={(e) => { e.stopPropagation(); setShowRelativeDate((v) => !v) }}
                        title="Tap to toggle relative date"
                    >
                        📅 {showRelativeDate && ep.airDate ? formatRelativeDate(ep.airDate) : airDateFormatted}
                    </button>
                )}
                <div className={styles.episodeDetailMeta}>
                    {detail && typeof detail.voteAverage === 'number' && detail.voteAverage > 0 && (
                        <span
                            className={styles.episodeDetailMetaItem}
                            title={detail.voteCount ? `${detail.voteCount.toLocaleString()} votes` : undefined}
                        >
                            ⭐ {detail.voteAverage.toFixed(1)}
                            {detail.voteCount ? <small> ({formatCompactVoteCount(detail.voteCount)})</small> : null}
                        </span>
                    )}
                    {detail && typeof detail.runtime === 'number' && detail.runtime > 0 && (
                        <span className={styles.episodeDetailMetaItem}>⏱️ {formatRuntime(detail.runtime)}</span>
                    )}
                </div>
                <p className={styles.modalDescription}>
                    {detail === null
                        ? 'Loading…'
                        : detail.overview || 'No description available.'}
                </p>
                <button type="button" className={styles.secondaryButton} style={{ width: '100%' }} onClick={onClose}>
                    Close
                </button>
            </div>
        </div>
    )
}

function EpisodeButton({ ep, showId, seasonNum, onToggleEpisode, isTracked = true }: {
    ep: Episode
    showId: string
    seasonNum: number
    onToggleEpisode: (showId: string, season: number, episode: number) => void
    isTracked?: boolean
}) {
    const [loading, setLoading] = useState(false)
    const [modalOpen, setModalOpen] = useState(false)
    const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const didLongPress = useRef(false)

    const startLongPress = useCallback(() => {
        didLongPress.current = false
        longPressTimer.current = setTimeout(() => {
            didLongPress.current = true
            setModalOpen(true)
        }, 750)
    }, [])

    const cancelLongPress = useCallback(() => {
        if(longPressTimer.current) clearTimeout(longPressTimer.current)
    }, [])

    const handleClick = async () => {
        if(didLongPress.current) return   // long-press consumed the interaction
        if(!isTracked || loading) return
        setLoading(true)
        try {
            await onToggleEpisode(showId, seasonNum, ep.episode)
        } finally {
            setLoading(false)
        }
    }

    return (
        <>
            {modalOpen && <EpisodeDescriptionModal ep={ep} showId={showId} onClose={() => setModalOpen(false)} />}
            <button
                type="button"
                className={`${styles.episodeButton} ${ep.watched ? styles.episodeWatched : ''} ${!isTracked ? styles.episodeDisabled : ''}`}
                onClick={handleClick}
                onMouseDown={startLongPress}
                onMouseUp={cancelLongPress}
                onMouseLeave={cancelLongPress}
                onTouchStart={startLongPress}
                onTouchEnd={cancelLongPress}
                onTouchCancel={cancelLongPress}
                title={`${ep.title} — hold to see description`}
                disabled={loading}
            >
                <span className={styles.episodeNumber}>E{ep.episode}</span>
                <span className={styles.episodeTitle}>{loading ? 'Updating…' : ep.title}</span>
                {ep?.airDate && (
                    <span className={styles.episodeAirDate}>
                        {formatEpisodeAirDate(ep.airDate)}
                    </span>
                )}
            </button>
        </>
    )
}

export default function ShowSeasons({ showId, seasons, onToggleEpisode, onRefetch, onOptimisticUpdate, isTracked = true }: ShowSeasonsProps) {
    return (
        <div className={styles.seasonsContainer}>
            {seasons.map((season) => (
                <details key={season.season} open={!season.episodes.every(ep => ep.watched)} className={styles.seasonSection}>
                    <summary style={{ cursor: 'pointer', listStyle: 'none' }}>
                        <SeasonHeader
                            season={season}
                            showId={showId}
                            onRefetch={onRefetch}
                            onOptimisticUpdate={onOptimisticUpdate}
                            isTracked={isTracked}
                        />
                    </summary>

                    <div className={styles.episodeGrid}>
                        {season.episodes.map((ep) => (
                            <EpisodeButton
                                key={ep.id}
                                ep={ep}
                                showId={showId}
                                seasonNum={season.season}
                                onToggleEpisode={onToggleEpisode}
                                isTracked={isTracked}
                            />
                        ))}
                    </div>
                </details>
            ))}
        </div>
    )
}