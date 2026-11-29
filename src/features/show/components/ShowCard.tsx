import { useRef, useState, type ReactNode, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { FiCheck, FiExternalLink, FiList, FiPlay, FiShare2 } from 'react-icons/fi'
import type { TvShow } from "../../../services/apiTypes"
import styles from '../../../App.module.css'
import AddToListModal from './AddToListModal'

type ShowCardProps = {
    show: TvShow
    action?: ReactNode
    onClick?: (show: TvShow) => void
    compact?: boolean
    showReleaseDate?: boolean
    /** Hide the next-episode title span (use when the card layout must be uniform height) */
    hideEpisodeTitle?: boolean
    /** Optional watched action shown in the long-press sheet (e.g. mark episode / movie watched) */
    watchedAction?: {
        label: string
        onClick: () => void | Promise<void>
    }
    /** Additional actions shown in the long-press sheet below the standard ones */
    extraActions?: Array<{
        icon: ReactNode
        label: string
        onClick: () => void | Promise<void>
    }>
}

function CardInner({ show, action, compact, showReleaseDate, hideEpisodeTitle }: Omit<ShowCardProps, 'onClick'>) {
    const releaseDateString = show.releaseDate ? new Date(show.releaseDate).getFullYear() : null
    return (
        <article className={`${styles.showCard} ${compact ? styles.showCardCompact : ''}`}>
            <div className={compact ? styles.showCardImageWrapCompact : styles.showCardImageWrap}>
                {show.posterUrl ? (
                    <img src={show.posterUrl} alt={show.title} className={styles.showCardImage} />
                ) : (
                    <svg width="48" height="34" viewBox="0 0 48 34" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                        <rect width="48" height="34" rx="6" fill="#E6E6E6" />
                    </svg>
                )}
            </div>
            <div className={`${styles.showCardBody} ${compact ? styles.showCardBodyCompact : ''}`}>
                <strong className={styles.showCardTitle}>
                    {show.title}{showReleaseDate && releaseDateString ? ` (${releaseDateString})` : ''}
                </strong>
                {!compact && !hideEpisodeTitle && <span>{show.nextUserEpisode?.title}</span>}
                {action ?? null}
            </div>
        </article>
    )
}

function showPath(show: TvShow) {
    return `/show/${encodeURIComponent(show.id)}`
}

function absoluteShowUrl(show: TvShow) {
    return `${window.location.origin}${showPath(show)}`
}

function buildYouTubeSearchUrl(show: TvShow) {
    const mediaType = show.mediaType === 'movie' ? 'movie' : 'tv show'
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${show.title} ${mediaType} official trailer`)}`
}

function buildRottenTomatoesSearchUrl(show: TvShow) {
    return `https://www.rottentomatoes.com/search?search=${encodeURIComponent(show.title)}`
}

export default function ShowCard({ show, action, onClick, compact = false, showReleaseDate = false, hideEpisodeTitle = false, watchedAction, extraActions }: ShowCardProps) {
    const [sheetOpen, setSheetOpen] = useState(false)
    const [listModalOpen, setListModalOpen] = useState(false)
    const [titleCopied, setTitleCopied] = useState(false)
    const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const didLongPress = useRef(false)
    const touchOrigin = useRef<{ x: number; y: number } | null>(null)
    const targetUrl = showPath(show)

    const startLongPress = (clientX?: number, clientY?: number) => {
        didLongPress.current = false
        touchOrigin.current = clientX != null && clientY != null ? { x: clientX, y: clientY } : null
        longPressTimer.current = setTimeout(() => {
            didLongPress.current = true
            setSheetOpen(true)
            if(navigator.vibrate) {
                navigator.vibrate(20)
            }
        }, 500)
    }

    const cancelLongPress = () => {
        if(longPressTimer.current) {
            clearTimeout(longPressTimer.current)
            longPressTimer.current = null
        }
        touchOrigin.current = null
    }

    const onTouchMove = (e: TouchEvent) => {
        const origin = touchOrigin.current
        const touch = e.touches[0]
        if(!origin || !touch) return
        if(Math.abs(touch.clientX - origin.x) > 10 || Math.abs(touch.clientY - origin.y) > 10) {
            cancelLongPress()
        }
    }

    async function handleShare() {
        const url = absoluteShowUrl(show)
        try {
            if(navigator.share) {
                await navigator.share({ title: show.title, text: show.title, url })
            } else {
                await navigator.clipboard.writeText(url)
            }
        } catch {
            // User cancelled the share sheet
        }
        setSheetOpen(false)
    }

    async function handleCopyTitle() {
        try {
            await navigator.clipboard.writeText(show.title)
            setTitleCopied(true)
            window.setTimeout(() => setTitleCopied(false), 1500)
        } catch {
            // Clipboard may be unavailable
        }
    }

    async function handleWatchedAction() {
        if(!watchedAction) return
        setSheetOpen(false)
        await watchedAction.onClick()
    }

    return (
        <>
            <Link
                to={targetUrl}
                className={styles.showCardButton}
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
                onClick={(e) => {
                    if(didLongPress.current) {
                        e.preventDefault()
                        return
                    }
                    // If special modifier keys (Ctrl/Cmd/Shift/Alt) or middle-click aren't used, allow custom handler
                    if(onClick && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                        e.preventDefault()
                        onClick(show)
                    }
                }}
                onContextMenu={(e) => e.preventDefault()}
            >
                <CardInner show={show} action={action} compact={compact} showReleaseDate={showReleaseDate} hideEpisodeTitle={hideEpisodeTitle} />
            </Link>

            {sheetOpen && createPortal(
                <>
                    <div
                        className={styles.modalOverlay}
                        style={{ alignItems: 'flex-end', padding: 0 }}
                        onClick={() => setSheetOpen(false)}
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
                                href={absoluteShowUrl(show)}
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
                            onClick={() => {
                                setSheetOpen(false)
                                setListModalOpen(true)
                            }}
                        >
                            <FiList size={18} aria-hidden />
                            Add to list
                        </button>
                        {watchedAction && (
                            <button
                                className={styles.ytActionSheetItem}
                                type="button"
                                onClick={() => { void handleWatchedAction() }}
                            >
                                <FiCheck size={18} aria-hidden />
                                {watchedAction.label}
                            </button>
                        )}
                        {extraActions?.map((action) => (
                            <button
                                key={action.label}
                                className={styles.ytActionSheetItem}
                                type="button"
                                onClick={() => { setSheetOpen(false); void action.onClick() }}
                            >
                                {action.icon}
                                {action.label}
                            </button>
                        ))}
                        <a
                            className={styles.ytActionSheetItem}
                            href={buildYouTubeSearchUrl(show)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setSheetOpen(false)}
                        >
                            <FiPlay size={18} aria-hidden />
                            YT
                        </a>
                        <a
                            className={styles.ytActionSheetItem}
                            href={buildRottenTomatoesSearchUrl(show)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setSheetOpen(false)}
                        >
                            <span aria-hidden style={{ width: 18, display: 'inline-flex', justifyContent: 'center' }}>🍅</span>
                            RT
                        </a>
                        <button
                            className={styles.ytActionSheetItem}
                            type="button"
                            onClick={() => setSheetOpen(false)}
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
