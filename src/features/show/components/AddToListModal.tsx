import { useEffect, useRef, useState } from 'react'
import type { TvShow, UserList } from '../../../services/apiTypes'
import * as api from '../../../services/api'
import styles from '../../../App.module.css'

type AddToListModalProps = {
	show: TvShow
	onClose: () => void
	onMembershipChange?: (count: number) => void
}

function countMembership(lists: UserList[], itemId: string) {
	return lists.filter((list) => list.items.some((item) => item.itemId === itemId)).length
}

export default function AddToListModal({ show, onClose, onMembershipChange }: AddToListModalProps) {
	const [lists, setLists] = useState<UserList[]>([])
	const [loading, setLoading] = useState(true)
	const [msg, setMsg] = useState<string | null>(null)
	const [newListName, setNewListName] = useState('')
	const onMembershipChangeRef = useRef(onMembershipChange)
	onMembershipChangeRef.current = onMembershipChange

	const mediaType = show.mediaType === 'movie' ? 'movie' : 'tv'

	useEffect(() => {
		let cancelled = false
		setLoading(true)
		void api.getUserLists(mediaType).then((result) => {
			if(cancelled) return
			setLists(result)
			onMembershipChangeRef.current?.(countMembership(result, show.id))
			setLoading(false)
		}).catch((error) => {
			if(cancelled) return
			setMsg(error instanceof Error ? error.message : 'Could not load lists')
			setLoading(false)
		})
		return () => { cancelled = true }
	}, [mediaType, show.id])

	function syncLists(next: UserList[]) {
		setLists(next)
		onMembershipChangeRef.current?.(countMembership(next, show.id))
	}

	return (
		<div className={styles.modalOverlay} onClick={onClose}>
			<div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
				<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
					<h3 style={{ margin: 0 }}>Add to Custom List</h3>
					<button className={styles.secondaryButton} onClick={onClose} type="button">✕</button>
				</div>

				{msg && <p style={{ color: 'var(--accent)', fontWeight: 'bold' }}>{msg}</p>}

				<div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
					<input
						value={newListName}
						onChange={(e) => setNewListName(e.target.value)}
						placeholder="New list name"
						style={{ flex: 1, minWidth: 0, padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', font: 'inherit' }}
					/>
					<button
						className={styles.primaryButton}
						type="button"
						disabled={!newListName.trim()}
						onClick={async () => {
							if(!newListName.trim()) return
							try {
								const created = await api.createUserList(newListName.trim(), undefined, mediaType)
								const updated = await api.addListItem(created.id, {
									itemId: show.id,
									title: show.title,
									posterUrl: show.posterUrl,
									releaseDate: show.releaseDate,
								})
								setNewListName('')
								syncLists([...lists, updated])
								setMsg(`Created "${updated.name}" and added ${show.title}`)
							} catch(error) {
								setMsg(error instanceof Error ? error.message : 'Could not create list')
							}
						}}
					>
						Create
					</button>
				</div>

				{loading ? (
					<div className={styles.loadingBar} />
				) : lists.length === 0 ? (
					<p style={{ color: 'var(--text-muted)' }}>
						No {mediaType === 'movie' ? 'movie' : 'TV'} lists found. Create one above!
					</p>
				) : (
					<div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '240px', overflowY: 'auto' }}>
						{lists.map((list) => {
							const inList = list.items.some((item) => item.itemId === show.id)
							return (
								<div
									key={list.id}
									style={{
										display: 'flex',
										justifyContent: 'space-between',
										alignItems: 'center',
										padding: '10px 14px',
										borderRadius: '8px',
										background: 'var(--bg, #222)',
										border: '1px solid var(--border)',
									}}
								>
									<div>
										<strong>{list.name}</strong>
										<div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{list.items.length} items</div>
									</div>
									<button
										className={inList ? styles.secondaryButton : styles.primaryButton}
										type="button"
										onClick={async () => {
											try {
												if(inList) {
													const updated = await api.removeListItem(list.id, show.id)
													setMsg(`Removed from "${list.name}"`)
													syncLists(lists.map((entry) => entry.id === updated.id ? updated : entry))
												} else {
													const updated = await api.addListItem(list.id, {
														itemId: show.id,
														title: show.title,
														posterUrl: show.posterUrl,
														releaseDate: show.releaseDate,
													})
													setMsg(`Added to "${list.name}"!`)
													syncLists(lists.map((entry) => entry.id === updated.id ? updated : entry))
												}
											} catch(error) {
												setMsg(error instanceof Error ? error.message : 'Could not update list')
											}
										}}
									>
										{inList ? 'Remove' : 'Add'}
									</button>
								</div>
							)
						})}
					</div>
				)}
			</div>
		</div>
	)
}
