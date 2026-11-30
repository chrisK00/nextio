import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { TvShow } from "../../../services/apiTypes"
import ShowCard from '../../show/components/ShowCard'
import styles from '../../../App.module.css'
import useShows from '../hooks/useShows'
import FilterButton from '../../../components/common/FilterButton'
import { getLastLibraryExport, hasRecentLibraryExport, prefetchShowDetails } from '../../../services/api'
import { useAppContext } from '../../../state/AppContext'
import useGenreFilter from '../../../hooks/useGenreFilter'
import GenreSelect from '../../../components/common/GenreSelect'
import LibraryStatusBanner from '../../../components/common/LibraryStatusBanner'
import { FiX } from 'react-icons/fi'

type UnwatchedFilter = 'continue' | 'all' | 'notStarted'

const unwatchedFilters: Array<{ key: UnwatchedFilter; label: string; tooltip: string }> = [
	{ key: 'continue', label: 'Continue', tooltip: 'Shows you\'ve already started watching at least 1 episode.' },
	{ key: 'all', label: 'All', tooltip: 'Every show that you have available unwatched episodes.' },
	{ key: 'notStarted', label: 'Not started', tooltip: 'Shows you\'ve added to your library but haven\'t watched a single episode of yet.' },
]

function getEmptyState(filter: UnwatchedFilter) {
	switch(filter) {
		case 'continue':
			return 'No continuing shows right now.'
		case 'all':
			return 'No unwatched episodes found. Add more shows to follow.'
		case 'notStarted':
			return 'No not started shows yet.'
	}
}

export default function UnwatchedPage() {
	const navigate = useNavigate()
	const [searchParams, setSearchParams] = useSearchParams()
	const { shows, loading, error, retry } = useShows('unwatched')
	const { toggleEpisode } = useAppContext()
	const [lastExportAt, setLastExportAt] = useState<string | null>(null)
	const [exportStatusLoaded, setExportStatusLoaded] = useState(false)
	const [showBackupReminder, setShowBackupReminder] = useState(true)
	useEffect(() => {
		let active = true
		void (async () => {
			const exportAt = await getLastLibraryExport()
			if(active && exportAt !== undefined) {
				setLastExportAt(exportAt)
				setExportStatusLoaded(true)
			}
		})()
		return () => { active = false }
	}, [])
	useEffect(() => {
		const mostRecentlyWatchedShow = shows.find((show) => show.episodesWatched > 0)
		if(mostRecentlyWatchedShow) {
			void prefetchShowDetails(mostRecentlyWatchedShow.id)
		}
	}, [shows])
	const filter = (searchParams.get('filter') as UnwatchedFilter | null) ?? 'continue'
	const [genre, setGenre] = useState(() => sessionStorage.getItem('unwatched_genre') ?? '')
	useEffect(() => {
		sessionStorage.setItem('unwatched_genre', genre)
	}, [genre])

	const filteredShows = useMemo(() => {
		return shows.filter((show) => {
			switch(filter) {
				case 'continue':
					return show.episodesWatched > 0
				case 'notStarted':
					return show.episodesWatched === 0
				case 'all':
					return true
			}
		})
	}, [shows, filter])
	const { genres, counts, loading: genresLoading, filter: filterByGenre } = useGenreFilter(filteredShows)
	const visibleShows = filterByGenre('', genre)

	useLayoutEffect(() => {
		if(loading || (genre && genresLoading)) {
			return
		}

		const savedScroll = sessionStorage.getItem('unwatched_scroll')
		if(savedScroll === null) {
			return
		}

		sessionStorage.removeItem('unwatched_scroll')
		const scrollTop = Number(savedScroll)
		if(Number.isFinite(scrollTop)) {
			window.scrollTo({ top: scrollTop, behavior: 'instant' as ScrollBehavior })
		}
	}, [loading, genresLoading, visibleShows, genre])

	function handleShowClick(show: TvShow) {
		sessionStorage.setItem('unwatched_scroll', String(window.scrollY))
		navigate(`/show/${encodeURIComponent(show.id)}`)
	}

	function setFilter(nextFilter: UnwatchedFilter) {
		const params = new URLSearchParams(searchParams)
		if(nextFilter === 'continue') {
			params.delete('filter')
		} else {
			params.set('filter', nextFilter)
		}
		setSearchParams(params)
	}

	if(loading) {
		return (
			<main className={styles.mainPanel}>
				<LibraryStatusBanner />
				<div className={styles.loadingBar} />
			</main>
		)
	}
	if(error) {
		return <main className={styles.mainPanel}><LibraryStatusBanner /><div className={styles.emptyState} role="alert"><p>Could not load shows: {error}</p><button className={styles.secondaryButton} type="button" onClick={() => void retry()}>Try again</button></div></main>
	}

	return (
		<main className={styles.mainPanel}>
			<LibraryStatusBanner />
			{exportStatusLoaded && showBackupReminder && !hasRecentLibraryExport(lastExportAt) && (
				<div className={styles.backupReminder} role="status">
					<div className={styles.backupReminderHeader}>
						<p className={styles.backupReminderText}>Keep your library safe</p>
						<div className={styles.backupReminderActions}>
							<button className={styles.backupReminderLink} onClick={() => navigate('/settings')} type="button">Export now</button>
							<button className={styles.backupReminderDismiss} onClick={() => setShowBackupReminder(false)} type="button" aria-label="Dismiss backup reminder">
								<FiX size={18} aria-hidden="true" />
							</button>
						</div>
					</div>
				</div>
			)}
			<section className={styles.tabContent}>
				<div className={styles.watchingToolbar}>
					<div className={styles.sortControls}>
						{unwatchedFilters.map((item) => (
							<FilterButton
								key={item.key}
								label={item.label}
								active={filter === item.key}
								tooltip={item.tooltip}
								onClick={() => setFilter(item.key)}
							/>
						))}
						<GenreSelect genres={genres} counts={counts} loading={genresLoading} value={genre} onChange={setGenre} />
					</div>
				</div>
				{genre && genresLoading && visibleShows.length === 0 ? (
					<div className={styles.loadingBar} />
				) : visibleShows.length === 0 ? (
					<div className={styles.emptyState}>{getEmptyState(filter)}</div>
				) : (
					<div className={styles.unwatchedGrid}>
						{visibleShows.map((show) => {
							const next = show.nextUserEpisode
							return (
								<ShowCard
									key={show.id}
									show={show}
									onClick={handleShowClick}
									hideEpisodeTitle
									watchedAction={next ? {
										label: `Mark S${next.season} E${next.episode} watched`,
										onClick: () => toggleEpisode(show.id, next.season, next.episode),
									} : undefined}
									action={
										<div className={styles.unwatchedCardFooter}>
											<span className={styles.unwatchedEpTitle}>
												{next?.title &&
													(next.title.length > 20
														? `${next.title.slice(0, 20)}...`
														: next.title)}
											</span>
											<span className={`${styles.badge} ${styles.badgeNext}`}>▶ S{next?.season} E{next?.episode}</span>
										</div>
									}
								/>
							)
						})}
					</div>
				)}
			</section>
		</main>
	)
}
