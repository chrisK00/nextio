import { useState, useEffect, useRef } from 'react'
import type { TvShow } from "../../../services/apiTypes"
import styles from '../../../App.module.css'
import { FiArrowLeft, FiExternalLink, FiShare2, FiStar } from 'react-icons/fi'
import { CiBookmark } from 'react-icons/ci'
import ShowSeasons from './ShowSeasons'
import AddToListModal from './AddToListModal'
import * as api from '../../../services/api'

type ShowDetailPanelProps = {
	show: TvShow | null
	isLoading: boolean
	onBack: () => void
	onToggleEpisode: (showId: string, season: number, episode: number) => void
	onFollowToggle: (show: TvShow, tracked: boolean) => void
	onToggleMovieWatched?: (show: TvShow, watched: boolean) => void
	isMovieWatched?: boolean
	isTracked: boolean
	onRefetch?: () => Promise<TvShow | null>
}

function buildYouTubeSearchUrl(title: string, mediaType: string, seasonNum?: number): string {
	const base = `${title} ${mediaType === 'movie' ? 'movie' : 'tv show'}`
	const query = seasonNum != null ? `${base} season ${seasonNum} recap` : `${base} official trailer`
	return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
}

function buildYouTubeAppUrl(title: string, mediaType: string, seasonNum?: number): string {
	const base = `${title} ${mediaType === 'movie' ? 'movie' : 'tv show'}`
	const query = seasonNum != null ? `${base} season ${seasonNum} recap` : `${base} official trailer`
	return `vnd.youtube://results?search_query=${encodeURIComponent(query)}`
}

function formatCompactCount(value: number): string {
	if(value >= 1000000) return `${(value / 1000000).toFixed(1).replace('.0', '')}m`
	if(value >= 1000) return `${(value / 1000).toFixed(1).replace('.0', '')}k`
	return `${value}`
}

function formatHumanDate(dateStr: string): string {
	try {
		const date = new Date(dateStr)
		return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
	} catch {
		return dateStr
	}
}

function getInitials(name: string): string {
	return name
		.split(' ')
		.filter(Boolean)
		.slice(0, 2)
		.map((w) => w[0].toUpperCase())
		.join('')
}

function YtButton({ show }: { show: TvShow }) {
	const [optionsOpen, setOptionsOpen] = useState(false)
	const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
	const didLongPress = useRef(false)

	const startLongPress = () => {
		didLongPress.current = false
		longPressTimer.current = setTimeout(() => {
			didLongPress.current = true
			setOptionsOpen(true)
		}, 500)
	}

	const cancelLongPress = () => {
		if(longPressTimer.current) clearTimeout(longPressTimer.current)
	}

	const handleTap = () => {
		if(didLongPress.current) return
		window.location.href = buildYouTubeAppUrl(show.title, show.mediaType ?? 'tv')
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
			// User cancelled
		}
		setOptionsOpen(false)
	}

	// Last fully-watched season — that's the one worth recapping
	const recapSeason = show.seasons
		? [...show.seasons].reverse().find((s) => s.episodes.length > 0 && s.episodes.every((ep) => ep.watched))?.season
		: undefined

	return (
		<>
			<button
				className={styles.secondaryButton}
				type="button"
				title="Watch trailer — hold for more options"
				onMouseDown={startLongPress}
				onMouseUp={cancelLongPress}
				onMouseLeave={cancelLongPress}
				onTouchStart={startLongPress}
				onTouchEnd={cancelLongPress}
				onTouchCancel={cancelLongPress}
				onClick={handleTap}
				style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
			>
				▶ YT
			</button>

			{optionsOpen && (
				<>
					<div
						className={styles.modalOverlay}
						style={{ alignItems: 'flex-end', padding: 0 }}
						onClick={() => setOptionsOpen(false)}
					/>
					<div className={styles.ytActionSheet}>
						<div className={styles.ytActionSheetHandle} />
						<div className={styles.ytActionSheetTitleRow}>
							<span className={styles.ytActionSheetTitle}>{show.title}</span>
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
								onClick={() => setOptionsOpen(false)}
							>
								<FiExternalLink size={16} aria-hidden />
							</a>
						</div>
						<a
							className={styles.ytActionSheetItem}
							href={buildYouTubeSearchUrl(show.title, show.mediaType ?? 'tv')}
							target="_blank"
							rel="noopener noreferrer"
							onClick={() => setOptionsOpen(false)}
						>
							🌐 Open trailer in browser
						</a>
						<button
							className={styles.ytActionSheetItem}
							type="button"
							onClick={() => { setOptionsOpen(false); window.location.href = buildYouTubeAppUrl(show.title, show.mediaType ?? 'tv') }}
						>
							▶ Open trailer in YouTube app
						</button>
						{show.mediaType !== 'movie' && recapSeason != null && (
							<button
								className={styles.ytActionSheetItem}
								type="button"
								onClick={() => { setOptionsOpen(false); window.location.href = buildYouTubeAppUrl(show.title, show.mediaType ?? 'tv', recapSeason) }}
							>
								🎬 Season {recapSeason} recap
							</button>
						)}
						<button
							className={styles.ytActionSheetItem}
							type="button"
							onClick={() => setOptionsOpen(false)}
							style={{ color: 'var(--text)', opacity: 0.6 }}
						>
							Cancel
						</button>
					</div>
				</>
			)}
		</>
	)
}

export default function ShowDetailPanel({ show, isLoading, onBack, onToggleEpisode, onFollowToggle, onToggleMovieWatched, isMovieWatched = false, isTracked, onRefetch }: ShowDetailPanelProps) {
	const [localShow, setLocalShow] = useState<TvShow | null>(show)
	const displayShow = localShow ?? show
	const maxDescriptionLength = 70;

	const [isDescriptionExpanded, setDescriptionExpanded] = useState(false);
	const [showStickyHeader, setShowStickyHeader] = useState(false);
	const [titleCopied, setTitleCopied] = useState(false);
	const [showListModal, setShowListModal] = useState(false);
	const [listMembershipCount, setListMembershipCount] = useState(0);
	const [showAllCast, setShowAllCast] = useState(true);
	const seasonsRef = useRef<HTMLDivElement>(null);
	const description = show?.description || '';

	const nextEpisodeDateString = displayShow?.nextAiringEpisode?.releaseDate ? new Date(displayShow?.nextAiringEpisode?.releaseDate)
		.toDateString()
		: null;

	const releaseYear = (show?.releaseDate || displayShow?.releaseDate) ? new Date((show?.releaseDate || displayShow?.releaseDate)!).getFullYear() : null;

	const isMovie = displayShow?.mediaType === 'movie';

	useEffect(() => {
		if(!displayShow?.id) {
			setListMembershipCount(0)
			return
		}
		let cancelled = false
		const mediaType = displayShow.mediaType === 'movie' ? 'movie' : 'tv'
		const itemId = displayShow.id
		void api.getUserLists(mediaType).then((lists) => {
			if(cancelled) return
			setListMembershipCount(lists.filter((list) => list.items.some((item) => item.itemId === itemId)).length)
		}).catch(() => {
			if(!cancelled) setListMembershipCount(0)
		})
		return () => { cancelled = true }
	}, [displayShow?.id, displayShow?.mediaType])

	useEffect(() => {
		const handleScroll = () => {
			if(window.scrollY > 180) {
				setShowStickyHeader(true)
			} else {
				setShowStickyHeader(false)
			}
		}
		window.addEventListener('scroll', handleScroll, { passive: true })
		return () => window.removeEventListener('scroll', handleScroll)
	}, [])

	useEffect(() => {
		if(!isMovie && displayShow?.seasons && displayShow.seasons.length > 0 && (displayShow.episodesWatched ?? 0) > 0) {
			let animationFrame = 0
			const timer = setTimeout(() => {
				const firstUnwatched = document.querySelector(`.${styles.episodeButton}:not(.${styles.episodeWatched})`)
				if(firstUnwatched && window.scrollY < 50) {
					const targetScrollY = firstUnwatched.getBoundingClientRect().top + window.scrollY - (window.innerHeight - firstUnwatched.getBoundingClientRect().height) / 2
					if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
						window.scrollTo(0, targetScrollY)
						return
					}

					const startScrollY = window.scrollY
					const distance = targetScrollY - startScrollY
					const startTime = performance.now()
					const duration = 400
					const animateScroll = (time: number) => {
						const progress = Math.min((time - startTime) / duration, 1)
						const easedProgress = 1 - Math.pow(1 - progress, 3)
						window.scrollTo(0, startScrollY + distance * easedProgress)
						if(progress < 1) {
							animationFrame = window.requestAnimationFrame(animateScroll)
						}
					}
					animationFrame = window.requestAnimationFrame(animateScroll)
				}
			}, 300)
			return () => {
				clearTimeout(timer)
				window.cancelAnimationFrame(animationFrame)
			}
		}
	}, [displayShow?.id, displayShow?.seasons, isMovie])

	function scrollToTop() {
		window.scrollTo({ top: 0, behavior: 'smooth' })
	}

	function recomputeCounts(s: TvShow) {
		const watched = (s.seasons ?? []).reduce((acc, season) => acc + season.episodes.filter((ep) => ep.watched).length, 0)
		return { ...s, episodesWatched: watched }
	}

	const handleToggleEpisode = async (showId: string, seasonNum: number, episodeNum: number) => {
		// Guard: episodes cannot be marked on a show the user isn't following.
		if(!isTracked) return

		setLocalShow((prev) => {
			if(!prev) return prev
			const copy: TvShow = JSON.parse(JSON.stringify(prev))
			const season = copy.seasons?.find((s) => s.season === seasonNum)
			if(!season) return prev
			const ep = season.episodes.find((e) => e.episode === episodeNum)
			if(!ep) return prev
			ep.watched = !ep.watched
			return recomputeCounts(copy)
		})

		try {
			await onToggleEpisode(showId, seasonNum, episodeNum)
		} catch {
			const fresh = await onRefetch?.()
			if(fresh) setLocalShow(fresh)
		}
	}

	const handleOptimisticSeasonUpdate = (seasonNum: number, episodeNums: number[], watched: boolean) => {
		setLocalShow((prev) => {
			if(!prev) return prev
			const copy: TvShow = JSON.parse(JSON.stringify(prev))
			const season = copy.seasons?.find((s) => s.season === seasonNum)
			if(!season) return prev
			season.episodes.forEach((ep) => {
				if(episodeNums.includes(ep.episode)) ep.watched = watched
			})
			return recomputeCounts(copy)
		})
	}
	if(isLoading && !displayShow) {
		return (
			<main className={styles.detailPanel}>
				<div className={styles.detailHeaderActions}>
					<button className={styles.detailBackBtn} onClick={onBack} type="button" aria-label="Back" title="Back">
						<FiArrowLeft size={16} aria-hidden="true" />
					</button>
				</div>
				<div className={styles.emptyState}>Loading show details...</div>
			</main>
		)
	}

	if(!displayShow && !isLoading) {
		return (
			<main className={styles.detailPanel}>
				<div className={styles.detailHeaderActions}>
					<button className={styles.detailBackBtn} onClick={onBack} type="button" aria-label="Back" title="Back">
						<FiArrowLeft size={16} aria-hidden="true" />
					</button>
				</div>
			</main>
		)
	}

	return (
		<main className={styles.detailPanel}>
			{showStickyHeader && (
				<div className={styles.stickyDetailHeader} onClick={scrollToTop} role="button" tabIndex={0}>
					<button
						className={styles.secondaryButton}
						onClick={(e) => { e.stopPropagation(); onBack(); }}
						type="button"
						style={{ padding: '6px 12px', minHeight: '32px' }}
						aria-label="Back"
						title="Back"
					>
						<FiArrowLeft size={14} aria-hidden="true" />
						<span>Back</span>
					</button>
					<span className={styles.stickyTitle}>{displayShow?.title}</span>
					<span className={styles.stickyScrollHint}>↑ Top</span>
				</div>
			)}
			{isLoading && <div className={styles.loadingBar} />}
			<div className={styles.detailHeader}>
				<div className={`${styles.detailHeaderActions} ${isMovie ? styles.detailHeaderActionsMovie : ''}`}>
					<button className={styles.detailBackBtn} onClick={onBack} type="button" aria-label="Back" title="Back">
						<FiArrowLeft size={18} aria-hidden="true" />
					</button>

					<div className={styles.detailHeaderActionsCenter}>
						{show?.title && (
							<YtButton show={show} />
						)}
						{show?.title && (
							<a
								href={`https://www.rottentomatoes.com/search?search=${encodeURIComponent(`${show.title}`)}`}
								target="_blank"
								rel="noopener noreferrer"
								className={styles.secondaryButton}
								style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
								title="Find ratings on Rotten Tomatoes"
							>
								🍅 RT
							</a>
						)}
						<button
							className={`${styles.secondaryButton} ${styles.listsButton}`}
							onClick={() => setShowListModal(true)}
							type="button"
							title={listMembershipCount > 0 ? `In ${listMembershipCount} list${listMembershipCount === 1 ? '' : 's'}` : 'Add to lists'}
						>
							<CiBookmark size={16} aria-hidden="true" />
							<span>Lists</span>
							{listMembershipCount > 0 && (
								<span className={styles.listBadgeCorner} aria-label={`In ${listMembershipCount} lists`}>
									{listMembershipCount}
								</span>
							)}
						</button>
						{displayShow?.mediaType === 'movie' && isTracked && onToggleMovieWatched && (
							<button
								className={styles.secondaryButton}
								onClick={() => show && onToggleMovieWatched(show, !isMovieWatched)}
								type="button"
							>
								{isMovieWatched ? 'Mark unwatched' : 'Mark watched'}
							</button>
						)}
					</div>

					<button
						className={isTracked ? styles.detailFollowBtn : `${styles.detailFollowBtn} ${styles.detailFollowBtnActive}`}
						onClick={() => show && onFollowToggle(show, isTracked)}
						type="button"
						aria-pressed={isTracked}
						aria-label={isTracked ? 'Unfollow this show' : 'Follow this show'}
						title={isTracked ? 'Unfollow' : 'Follow'}
					>
						<FiStar
							size={20}
							aria-hidden="true"
							fill={isTracked ? 'currentColor' : 'none'}
						/>
						{isTracked && show?.isUpcomingMuted && (
							<span
								className={styles.detailFollowMutedBadge}
								title="Upcoming episodes are muted — this show won't appear on the Upcoming page"
							>
								🔇
							</span>
						)}
					</button>
				</div>

				{showListModal && displayShow && (
					<AddToListModal
						show={displayShow}
						onClose={() => setShowListModal(false)}
						onMembershipChange={setListMembershipCount}
					/>
				)}
				<div className={styles.detailHeaderMain}>
					{show?.posterUrl && (
						<div className={styles.detailThumbnail}>
							<img src={show.posterUrl} alt={`${show.title} poster`} />
						</div>
					)}
					<div className={styles.detailHeaderInfo}>
						<h2
						title="Click to copy title"
						style={{ cursor: 'pointer', userSelect: 'none' }}
						onClick={() => {
							if (!show?.title) {
								return
							}
							navigator.clipboard.writeText(show.title).then(() => {
								setTitleCopied(true)
								setTimeout(() => setTitleCopied(false), 2000)
							})
						}}
					>
						{show?.title}{releaseYear && <span className={styles.titleYear}> ({releaseYear})</span>}{titleCopied && <span style={{ marginLeft: '8px', fontSize: '0.75rem', fontWeight: 'normal', color: 'var(--accent)', verticalAlign: 'middle' }}>✓ copied</span>}
					</h2>
						<div className={styles.showMeta}>
							{show?.status && (
							show.mediaType === 'movie'
								? !['Released', 'released'].includes(show.status) && <span>{show.status}</span>
								: <span>{show.status}</span>
						)}
							{((typeof show?.voteAverage === 'number' && show.voteAverage > 0) || (typeof show?.runtime === 'number' && show.runtime > 0)) && (
								<div className={styles.showMetaRow} style={{ flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
									{typeof show?.voteAverage === 'number' && show.voteAverage > 0 && (
										<span title={show.voteCount ? `${show.voteCount.toLocaleString()} TMDb votes` : undefined}>
											⭐ <strong>{show.voteAverage.toFixed(1)}</strong>{show.voteCount ? <small style={{ opacity: 0.75 }}> ({formatCompactCount(show.voteCount)})</small> : null}
										</span>
									)}
									{typeof show?.runtime === 'number' && show.runtime > 0 && (
										<span>⏱️ {show.runtime >= 60 ? `${Math.floor(show.runtime / 60)}h ${show.runtime % 60}m` : `${show.runtime}m`}</span>
									)}
								</div>
							)}
							{show?.genres && show.genres.length > 0 && (
								<div className={styles.showGenres} title={show.genres.join(', ')}>
									{show.genres.map((genre) => (
										<span key={genre} className={styles.genreChip}>{genre}</span>
									))}
								</div>
							)}
							{isMovie && show?.releaseDate && (
								<div className={styles.releaseDateRow}>
									📅 <strong>{formatHumanDate(show.releaseDate)}</strong>
								</div>
							)}
							{isMovie && show?.contentRating && (
								<div>
									<span className={styles.ageRatingBadge} title="Age Rating">
										{show.contentRating}
									</span>
								</div>
							)}
							{!isMovie && nextEpisodeDateString && <div className={styles.showMetaNextAir}>Next: <strong>{nextEpisodeDateString}</strong></div>}
						</div>

						{!isMovie && description && (
							<p className={styles.showDescription}>
								{isDescriptionExpanded || description.length <= maxDescriptionLength
									? description
									: `${description.slice(0, maxDescriptionLength)}`}
								{description.length > maxDescriptionLength && (
									isDescriptionExpanded
										? <> <button
											onClick={() => setDescriptionExpanded(false)}
											style={{ border: 'none', background: 'none', color: 'var(--accent)', cursor: 'pointer', fontWeight: 'bold', padding: 0 }}
											type="button"
										>Less</button></>
										: <button
											onClick={() => setDescriptionExpanded(true)}
											style={{ border: 'none', background: 'none', color: 'var(--accent)', cursor: 'pointer', fontWeight: 700, fontSize: '1.2rem', padding: '0 1px' }}
											type="button"
										>...</button>
								)}
							</p>
						)}
					</div>
				</div>

				{/* Full-width synopsis for movies only */}
				{isMovie && description && (
					<div className={styles.synopsisSection}>
						<p className={styles.showDescriptionFull}>{description}</p>
					</div>
				)}

				{/* Cast list for movies only */}
				{isMovie && show?.cast && show.cast.length > 0 && (
					<div className={styles.castSection}>
						<div className={styles.castList}>
							{show.cast.slice(0, showAllCast ? 30 : 8).map((member) => (
								<a
									key={member.id}
									className={styles.castListItem}
									href={`https://www.google.com/search?q=${encodeURIComponent(member.name + ' actor')}`}
									target="_blank"
									rel="noopener noreferrer"
									title={`Search ${member.name}`}
								>
									{member.profileUrl ? (
										<img src={member.profileUrl} alt={member.name} className={styles.castAvatar} />
									) : (
										<div className={styles.castAvatarPlaceholder}>
											{getInitials(member.name)}
										</div>
									)}
									<div className={styles.castDetails}>
										<span className={styles.castName} title={member.name}>{member.name}</span>
										{member.character && (
											<span className={styles.castCharacter} title={member.character}>{member.character}</span>
										)}
									</div>
								</a>
							))}
						</div>
						{show.cast.length > 8 && (
							<button
								type="button"
								className={styles.castToggleBtn}
								onClick={() => setShowAllCast(!showAllCast)}
							>
								{showAllCast ? 'Show less' : `Show all (${show.cast.length})`}
							</button>
						)}
					</div>
				)}

				{show?.nextUserEpisode && (
					<div className={styles.nextUserEpisodeBanner}>
						<span className={`${styles.badge} ${styles.badgeNext}`}>Next to watch</span>
						<span style={{ fontSize: '0.9rem', color: 'var(--text-h)', fontWeight: 600 }}>
							S{show.nextUserEpisode.season} E{show.nextUserEpisode.episode}
							{show.nextUserEpisode.title ? ` · ${show.nextUserEpisode.title}` : ''}
						</span>
					</div>
				)}
			</div>

			{!isMovie && displayShow?.seasons && displayShow.seasons.length > 0 && (
				<div ref={seasonsRef}>
					<ShowSeasons
						showId={displayShow.id}
						seasons={displayShow.seasons}
						onToggleEpisode={handleToggleEpisode}
						onRefetch={onRefetch}
						onOptimisticUpdate={handleOptimisticSeasonUpdate}
						isTracked={isTracked}
					/>
				</div>
			)}
		</main>
	)
}
