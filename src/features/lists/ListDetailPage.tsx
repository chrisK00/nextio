import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams } from 'react-router-dom'
import { FiArrowLeft, FiExternalLink, FiList, FiPlay, FiShare2, FiTrash2 } from 'react-icons/fi'
import { getShowDetails, getUserList, removeListItem } from '../../services/api'
import type { TvShow, UserList } from '../../services/apiTypes'
import appStyles from '../../App.module.css'
import styles from './ListsPage.module.css'
import AddToListModal from '../show/components/AddToListModal'

type DisplayItem = UserList['items'][number] & { genres: string[] }
const emptyDisplayItems: DisplayItem[] = []

export default function ListDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [list, setList] = useState<UserList | null>(null)
  const [displayItems, setDisplayItems] = useState<DisplayItem[]>([])
  const [loadedListId, setLoadedListId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('')
  const [error, setError] = useState('')
  const [errorListId, setErrorListId] = useState<string | null>(null)
  const [sheetItem, setSheetItem] = useState<DisplayItem | null>(null)
  const [listModalItem, setListModalItem] = useState<DisplayItem | null>(null)
  const [titleCopied, setTitleCopied] = useState(false)
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const didLongPress = useRef(false)
  const touchOrigin = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if(!id) return
    let active = true

    getUserList(id).then((loaded) => {
      if(!active) return
      setList(loaded)
      setDisplayItems(loaded.items.map((item) => ({ ...item, genres: [] })))
      setLoadedListId(id)
      setError('')
      setErrorListId(null)
      void Promise.all(loaded.items.map(async (item) => [item.id, (await getShowDetails(item.itemId))?.genres ?? []] as const))
        .then((enriched) => {
          if(active) {
            const genresByItemId = new Map(enriched)
            setDisplayItems((current) => current.map((item) => ({ ...item, genres: genresByItemId.get(item.id) ?? item.genres })))
          }
        })
        .catch((error: unknown) => {
          console.warn('Could not load genres for list items:', error)
        })
    }).catch((e: unknown) => {
      if(active) {
        setError(e instanceof Error ? e.message : 'Could not load list')
        setErrorListId(id)
      }
    })

    return () => { active = false }
  }, [id])

  const currentList = loadedListId === id ? list : null
  const currentDisplayItems = loadedListId === id ? displayItems : emptyDisplayItems
  const currentError = errorListId === id ? error : ''
  const genres = useMemo(() => [...new Set(currentDisplayItems.flatMap((item) => item.genres))].sort(), [currentDisplayItems])
  const genreCounts = useMemo(() => Object.fromEntries(genres.map((itemGenre) => [itemGenre, currentDisplayItems.filter((item) => item.genres.includes(itemGenre)).length])), [genres, currentDisplayItems])
  const items = useMemo(() => currentDisplayItems.filter((item) => item.title.toLowerCase().includes(query.toLowerCase().trim()) && (!genre || item.genres.includes(genre))), [currentDisplayItems, query, genre])
  const listMediaType = currentList?.mediaType === 'movie' ? 'movie' : 'tv'

  const startLongPress = (item: DisplayItem, clientX?: number, clientY?: number) => {
    didLongPress.current = false
    touchOrigin.current = clientX != null && clientY != null ? { x: clientX, y: clientY } : null
    longPressTimer.current = setTimeout(() => {
      didLongPress.current = true
      setSheetItem(item)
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

  const toShowForListActions = (item: DisplayItem): TvShow => ({
    id: item.itemId,
    title: item.title,
    mediaType: listMediaType,
    status: '',
    episodesWatched: 0,
    episodesTotal: 0,
    description: '',
    posterUrl: item.posterUrl,
    releaseDate: item.releaseDate,
    genres: item.genres,
  })

  const getShowPath = (item: DisplayItem) => `/show/${encodeURIComponent(item.itemId)}`
  const getAbsoluteShowUrl = (item: DisplayItem) => `${window.location.origin}${getShowPath(item)}`
  const getYoutubeUrl = (item: DisplayItem) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} ${listMediaType === 'movie' ? 'movie' : 'tv show'} official trailer`)}`
  const getRottenUrl = (item: DisplayItem) => `https://www.rottentomatoes.com/search?search=${encodeURIComponent(item.title)}`

  async function handleShare(item: DisplayItem) {
    const url = getAbsoluteShowUrl(item)
    try {
      if(navigator.share) {
        await navigator.share({ title: item.title, text: item.title, url })
      } else {
        await navigator.clipboard.writeText(url)
      }
    } catch {
      // User cancelled the share sheet
    }
    setSheetItem(null)
  }

  if(currentError) return <main className={appStyles.mainPanel}><div className={styles.emptyState}>{currentError}</div></main>
  if(!currentList) return <main className={appStyles.mainPanel}><div className={styles.emptyState}>Loading list...</div></main>

  return (
    <main className={appStyles.mainPanel}>
      <section className={styles.page}>
        <header className={styles.detailHeader}>
          <div className={styles.detailHeaderTop}>
            <button className={appStyles.secondaryButton} type="button" onClick={() => navigate('/lists')}>
              <FiArrowLeft size={16} aria-hidden="true" />
              <span>Back</span>
            </button>
            <h1 className={styles.detailTitle}>{currentList.name}</h1>
          </div>

          {currentList.description ? (
            <p className={styles.detailDescription}>{currentList.description}</p>
          ) : null}

          <div className={styles.listFilters}>
            <input
              className={styles.filterInput}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search this list..."
            />
            <select
              className={styles.filterSelect}
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
            >
              <option value="">All genres</option>
              {genres.map((itemGenre) => (
                <option key={itemGenre} value={itemGenre}>
                  {itemGenre} ({genreCounts[itemGenre]})
                </option>
              ))}
            </select>
          </div>
        </header>

        {items.length === 0 ? (
          <div className={styles.emptyState}>{query ? 'No matching items.' : 'This list is empty.'}</div>
        ) : (
          <div className={styles.itemGrid}>
            {items.map((item) => (
              <div
                className={styles.itemCard}
                key={item.id}
                onClick={() => {
                  if(didLongPress.current) {
                    didLongPress.current = false
                    return
                  }
                  navigate(`/show/${encodeURIComponent(item.itemId)}`)
                }}
                onMouseDown={(e) => startLongPress(item, e.clientX, e.clientY)}
                onMouseUp={cancelLongPress}
                onMouseLeave={cancelLongPress}
                onTouchStart={(e) => {
                  const touch = e.touches[0]
                  startLongPress(item, touch?.clientX, touch?.clientY)
                }}
                onTouchMove={onTouchMove}
                onTouchEnd={cancelLongPress}
                onTouchCancel={cancelLongPress}
                onContextMenu={(e) => e.preventDefault()}
              >
                <div className={styles.itemPosterWrap}>
                  {item.posterUrl ? (
                    <img src={item.posterUrl} alt="" className={styles.itemPoster} loading="lazy" />
                  ) : (
                    <div className={styles.posterPlaceholder} />
                  )}
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} ${currentList.mediaType === 'movie' ? 'movie' : 'tv show'} official trailer`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.cardPlayBtn}
                    title="Watch trailer on YouTube"
                    aria-label={`Watch trailer for ${item.title} on YouTube`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <FiPlay size={14} style={{ marginLeft: '1px' }} />
                  </a>
                  <button
                    className={styles.cardDeleteBtn}
                    type="button"
                    title="Remove from list"
                    aria-label={`Remove ${item.title} from list`}
                    onClick={async (event) => {
                      event.stopPropagation()
                      const updated = await removeListItem(currentList.id, item.itemId)
                      setList(updated)
                      setDisplayItems((current) => current.filter((displayItem) => displayItem.id !== item.id))
                    }}
                  >
                    <FiTrash2 size={15} />
                  </button>
                </div>
                <div className={styles.itemCardBody}>
                  <strong className={styles.itemTitle}>{item.title}</strong>
                  {item.genres.length > 0 && (
                    <span className={styles.itemGenres}>{item.genres.slice(0, 2).join(' · ')}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      {sheetItem && createPortal(
        <>
          <div
            className={appStyles.modalOverlay}
            style={{ alignItems: 'flex-end', padding: 0 }}
            onClick={() => setSheetItem(null)}
          />
          <div className={appStyles.ytActionSheet} role="dialog" aria-label={`Actions for ${sheetItem.title}`}>
            <div className={appStyles.ytActionSheetHandle} />
            <div className={appStyles.ytActionSheetTitleRow}>
              <button
                className={appStyles.ytActionSheetTitle}
                type="button"
                title="Click to copy title"
                onClick={() => {
                  void navigator.clipboard.writeText(sheetItem.title).then(() => {
                    setTitleCopied(true)
                    window.setTimeout(() => setTitleCopied(false), 1500)
                  }).catch(() => {
                    // Clipboard may be unavailable
                  })
                }}
              >
                {sheetItem.title}{titleCopied ? ' ✓' : ''}
              </button>
              <button
                className={appStyles.ytActionSheetIconBtn}
                type="button"
                title="Share"
                aria-label="Share"
                onClick={() => { void handleShare(sheetItem) }}
              >
                <FiShare2 size={16} aria-hidden />
              </button>
              <a
                className={appStyles.ytActionSheetIconBtn}
                href={getAbsoluteShowUrl(sheetItem)}
                target="_blank"
                rel="noopener noreferrer"
                title="Open in new tab"
                aria-label="Open in new tab"
                onClick={() => setSheetItem(null)}
              >
                <FiExternalLink size={16} aria-hidden />
              </a>
            </div>
            <button
              className={appStyles.ytActionSheetItem}
              type="button"
              onClick={() => {
                const selectedItem = sheetItem
                setSheetItem(null)
                setListModalItem(selectedItem)
              }}
            >
              <FiList size={18} aria-hidden />
              Add to list
            </button>
            <a
              className={appStyles.ytActionSheetItem}
              href={getYoutubeUrl(sheetItem)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSheetItem(null)}
            >
              <FiPlay size={18} aria-hidden />
              YT
            </a>
            <a
              className={appStyles.ytActionSheetItem}
              href={getRottenUrl(sheetItem)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSheetItem(null)}
            >
              <span aria-hidden style={{ width: 18, display: 'inline-flex', justifyContent: 'center' }}>🍅</span>
              RT
            </a>
            <button
              className={appStyles.ytActionSheetItem}
              type="button"
              onClick={() => setSheetItem(null)}
              style={{ color: 'var(--text)', opacity: 0.6 }}
            >
              Cancel
            </button>
          </div>
        </>,
        document.body,
      )}
      {listModalItem && createPortal(
        <AddToListModal show={toShowForListActions(listModalItem)} onClose={() => setListModalItem(null)} />,
        document.body,
      )}
    </main>
  )
}
