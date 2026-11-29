import { useState, useEffect } from 'react'
import { getRecentEpisodes } from '../../../services/api'
import type { RecentEpisodeItem } from '../../../services/apiTypes'

export type RecentGroup = {
	label: string
	items: RecentEpisodeItem[]
}

/** Monday of the ISO week containing `dateUtc` (ms, UTC midnight). */
function weekStartUtc(dateUtc: number): number {
	const dow = new Date(dateUtc).getUTCDay()
	return dateUtc - ((dow + 6) % 7) * 24 * 60 * 60 * 1000
}

/** UTC midnight of the 1st of the month containing `dateUtc`. */
function monthStartUtc(dateUtc: number): number {
	const d = new Date(dateUtc)
	return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
}

function groupItems(items: RecentEpisodeItem[]): RecentGroup[] {
	const now = new Date()
	const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())

	const thisWeekStart  = weekStartUtc(todayUtc)
	const lastWeekStart  = thisWeekStart - 7 * 24 * 60 * 60 * 1000
	const thisMonthStart = monthStartUtc(todayUtc)
	const lastMonthStart = monthStartUtc(thisMonthStart - 1)

	const thisWeek:  RecentEpisodeItem[] = []
	const lastWeek:  RecentEpisodeItem[] = []
	const thisMonth: RecentEpisodeItem[] = []
	const lastMonth: RecentEpisodeItem[] = []

	for(const item of items) {
		const d = new Date(item.airDate)
		const epUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())

		if(epUtc >= thisWeekStart) {
			thisWeek.push(item)
		} else if(epUtc >= lastWeekStart) {
			lastWeek.push(item)
		} else if(epUtc >= thisMonthStart) {
			thisMonth.push(item)
		} else if(epUtc >= lastMonthStart) {
			lastMonth.push(item)
		}
	}

	const groups: RecentGroup[] = []
	if(thisWeek.length > 0)  groups.push({ label: 'This week',  items: thisWeek })
	if(lastWeek.length > 0)  groups.push({ label: 'Last week',  items: lastWeek })
	if(thisMonth.length > 0) groups.push({ label: 'This month', items: thisMonth })
	if(lastMonth.length > 0) groups.push({ label: 'Last month', items: lastMonth })
	return groups
}

type RecentReleasesState = {
	groups: RecentGroup[]
	loading: boolean
	error: string | null
}

export default function useRecentReleases(active: boolean, days: number = 28): RecentReleasesState {
	const [state, setState] = useState<RecentReleasesState>({ groups: [], loading: false, error: null })

	useEffect(() => {
		if(!active) return
		let cancelled = false
		setState({ groups: [], loading: true, error: null })
		void getRecentEpisodes(days).then((items) => {
			if(cancelled) return
			setState({ groups: groupItems(items), loading: false, error: null })
		}).catch((err: unknown) => {
			if(cancelled) return
			setState({ groups: [], loading: false, error: err instanceof Error ? err.message : 'Failed to load' })
		})
		return () => { cancelled = true }
	}, [active, days])

	return state
}
