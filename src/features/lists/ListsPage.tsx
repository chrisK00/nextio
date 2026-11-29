import { useCallback, useEffect, useRef, useState, type FormEvent, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { FiEdit2, FiLink, FiTrash2 } from 'react-icons/fi'
import appStyles from '../../App.module.css'
import styles from './ListsPage.module.css'
import { createUserList, deleteUserList, getUserLists, updateUserList } from '../../services/api'
import type { UserList } from '../../services/apiTypes'
import FilterButton from '../../components/common/FilterButton'

export default function ListsPage() {
  const navigate = useNavigate()
  const [lists, setLists] = useState<UserList[]>([])
  const [listMediaType, setListMediaType] = useState<'movie' | 'tv'>('movie')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [mediaType, setMediaType] = useState<'tv' | 'movie'>(listMediaType)
  const [isCreateExpanded, setIsCreateExpanded] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editError, setEditError] = useState('')
  const [isSavingEdit, setIsSavingEdit] = useState(false)

  const [sheetList, setSheetList] = useState<UserList | null>(null)
  const [linkCopied, setLinkCopied] = useState(false)

  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const didLongPress = useRef(false)
  const touchOrigin = useRef<{ x: number; y: number } | null>(null)

  const refresh = useCallback(async (mediaType: 'movie' | 'tv' = listMediaType) => {
    setLists(await getUserLists(mediaType))
  }, [listMediaType])

  useEffect(() => {
    let cancelled = false
    const fetchLists = async () => {
      try {
        const nextLists = await getUserLists(listMediaType)
        if(cancelled) return
        setLists(nextLists)
        setError('')
      } catch(e: unknown) {
        if(!cancelled) setError(e instanceof Error ? e.message : 'Could not load lists.')
      } finally {
        if(!cancelled) setLoading(false)
      }
    }
    void fetchLists()
    return () => { cancelled = true }
  }, [listMediaType, reloadKey])

  function changeListMediaType(nextMediaType: 'movie' | 'tv') {
    setLoading(true)
    setError('')
    setListMediaType(nextMediaType)
    setMediaType(nextMediaType)
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if(!name.trim()) return
    try {
      setError('')
      await createUserList(name.trim(), description.trim() || undefined, mediaType)
      setName('')
      setDescription('')
      setIsCreateExpanded(false)
      await refresh(listMediaType)
    } catch(e) {
      setError(e instanceof Error ? e.message : 'Could not create list')
    }
  }

  function startEditing(list: UserList) {
    setEditingId(list.id)
    setEditName(list.name)
    setEditDescription(list.description || '')
    setEditError('')
  }

  function cancelEditing() {
    setEditingId(null)
    setEditName('')
    setEditDescription('')
    setEditError('')
  }

  async function handleSaveEdit(id: string) {
    if(!editName.trim()) {
      setEditError('List name is required.')
      return
    }
    try {
      setIsSavingEdit(true)
      setEditError('')
      const updated = await updateUserList(id, editName.trim(), editDescription.trim() || undefined)
      setLists((current) => current.map((item) => (item.id === id ? { ...item, name: updated.name, description: updated.description } : item)))
      setEditingId(null)
    } catch(e) {
      setEditError(e instanceof Error ? e.message : 'Could not update list')
    } finally {
      setIsSavingEdit(false)
    }
  }

  async function handleDelete(id: string) {
    if(!window.confirm('Delete this list? This cannot be undone.')) return
    await deleteUserList(id)
    if(editingId === id) cancelEditing()
    setLists((current) => current.filter((list) => list.id !== id))
  }

  function startLongPress(list: UserList, clientX?: number, clientY?: number) {
    didLongPress.current = false
    touchOrigin.current = clientX != null && clientY != null ? { x: clientX, y: clientY } : null
    longPressTimer.current = setTimeout(() => {
      didLongPress.current = true
      setSheetList(list)
      if(navigator.vibrate) {
        navigator.vibrate(20)
      }
    }, 500)
  }

  function cancelLongPress() {
    if(longPressTimer.current) {
      clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
    touchOrigin.current = null
  }

  function onTouchMove(e: TouchEvent) {
    const origin = touchOrigin.current
    const touch = e.touches[0]
    if(!origin || !touch) return
    if(Math.abs(touch.clientX - origin.x) > 10 || Math.abs(touch.clientY - origin.y) > 10) {
      cancelLongPress()
    }
  }

  async function handleCopyLink(list: UserList) {
    const url = `${window.location.origin}/lists/${list.id}`
    try {
      await navigator.clipboard.writeText(url)
      setLinkCopied(true)
      window.setTimeout(() => setLinkCopied(false), 1500)
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <main className={appStyles.mainPanel}>
      <section className={styles.page}>
        {isCreateExpanded && (
          <form onSubmit={handleCreate} className={styles.form}>
            <input className={styles.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="List name" required />
            <input className={styles.input} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" />
            <button className={styles.createButton} type="submit">Create list</button>
            {error && <span>{error}</span>}
          </form>
        )}
        <div className={styles.mediaFilters} role="tablist" aria-label="List type">
          <div className={styles.mediaFilterTabs}>
            <FilterButton label="Movies" active={listMediaType === 'movie'} onClick={() => changeListMediaType('movie')} />
            <FilterButton label="TV shows" active={listMediaType === 'tv'} onClick={() => changeListMediaType('tv')} />
          </div>
          <button
            className={styles.newListBtn}
            type="button"
            aria-expanded={isCreateExpanded}
            onClick={() => setIsCreateExpanded((expanded) => !expanded)}
          >
            {isCreateExpanded ? '✕' : '+ New'}
          </button>
        </div>
        {loading ? <div className={styles.emptyState} role="status">Loading lists...</div> : error ? (
          <div className={styles.emptyState} role="alert">
            <p>Could not load lists: {error}</p>
            <button className={appStyles.secondaryButton} type="button" onClick={() => { setLoading(true); setReloadKey((key) => key + 1) }}>Try again</button>
          </div>
        ) : lists.length === 0 ? <div className={styles.emptyState}>No {listMediaType === 'movie' ? 'movie' : 'TV'} lists yet. Create one above.</div> : (
          <div className={styles.listGrid}>
            {lists.map((list) => (
              <div
                key={list.id}
                className={styles.listCard}
                onClick={editingId === list.id ? undefined : () => {
                  if(didLongPress.current) {
                    didLongPress.current = false
                    return
                  }
                  navigate(`/lists/${list.id}`)
                }}
                onMouseDown={(e) => {
                  if(editingId === list.id) return
                  startLongPress(list, e.clientX, e.clientY)
                }}
                onMouseUp={cancelLongPress}
                onMouseLeave={cancelLongPress}
                onTouchStart={(e) => {
                  if(editingId === list.id) return
                  const touch = e.touches[0]
                  startLongPress(list, touch?.clientX, touch?.clientY)
                }}
                onTouchMove={onTouchMove}
                onTouchEnd={cancelLongPress}
                onTouchCancel={cancelLongPress}
                onContextMenu={(e) => e.preventDefault()}
                style={editingId === list.id ? { cursor: 'default' } : undefined}
              >
                {editingId === list.id ? (
                  <form
                    className={styles.cardEditForm}
                    onSubmit={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      void handleSaveEdit(list.id)
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      className={styles.input}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="List name"
                      required
                      autoFocus
                    />
                    <input
                      className={styles.input}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      placeholder="Description (optional)"
                    />
                    {editError && <span className={styles.errorText}>{editError}</span>}
                    <div className={styles.cardActions}>
                      <button className={styles.saveButton} type="submit" disabled={isSavingEdit}>
                        {isSavingEdit ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        className={styles.cancelButton}
                        type="button"
                        disabled={isSavingEdit}
                        onClick={(e) => {
                          e.stopPropagation()
                          cancelEditing()
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className={styles.posterStack}>
                      {list.items.slice(0, 3).map((item, i) => (
                        item.posterUrl
                          ? <img key={item.id} src={item.posterUrl} alt="" className={styles.stackImg} style={{ '--i': i } as React.CSSProperties} />
                          : <div key={item.id} className={styles.stackPlaceholder} style={{ '--i': i } as React.CSSProperties} />
                      ))}
                      {list.items.length === 0 && (
                        <>
                          <div className={styles.stackPlaceholder} style={{ '--i': 0 } as React.CSSProperties} />
                          <div className={styles.stackPlaceholder} style={{ '--i': 1 } as React.CSSProperties} />
                          <div className={styles.stackPlaceholder} style={{ '--i': 2 } as React.CSSProperties} />
                        </>
                      )}
                    </div>
                    <div className={styles.listCardContent}>
                      <strong className={styles.listName}>{list.name}</strong>
                      <div className={styles.listMeta}>
                        {list.items.length} items
                      </div>
                      {list.description && <div className={styles.description}>{list.description}</div>}
                    </div>
                    <div className={styles.cardActions}>
                      <button
                        className={styles.editButton}
                        type="button"
                        aria-label="Edit list"
                        onClick={(event) => {
                          event.stopPropagation()
                          startEditing(list)
                        }}
                      >
                        <FiEdit2 size={15} />
                      </button>
                      <button
                        className={styles.deleteButton}
                        type="button"
                        aria-label="Delete list"
                        onClick={(event) => {
                          event.stopPropagation()
                          void handleDelete(list.id)
                        }}
                      >
                        <FiTrash2 size={15} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      {sheetList && createPortal(
        <>
          <div
            className={appStyles.modalOverlay}
            style={{ alignItems: 'flex-end', padding: 0 }}
            onClick={() => { setSheetList(null); setLinkCopied(false) }}
          />
          <div className={appStyles.ytActionSheet} role="dialog" aria-label={`Actions for ${sheetList.name}`}>
            <div className={appStyles.ytActionSheetHandle} />
            <div className={appStyles.ytActionSheetTitleRow}>
              <span className={appStyles.ytActionSheetTitle}>{sheetList.name}</span>
            </div>
            <button
              className={appStyles.ytActionSheetItem}
              type="button"
              onClick={() => { void handleCopyLink(sheetList) }}
            >
              <FiLink size={18} aria-hidden />
              {linkCopied ? 'Copied!' : 'Copy link'}
            </button>
            <button
              className={appStyles.ytActionSheetItem}
              type="button"
              onClick={() => {
                const list = sheetList
                setSheetList(null)
                setLinkCopied(false)
                startEditing(list)
              }}
            >
              <FiEdit2 size={18} aria-hidden />
              Edit
            </button>
            <button
              className={appStyles.ytActionSheetItem}
              type="button"
              style={{ color: '#ef4444' }}
              onClick={() => {
                const list = sheetList
                setSheetList(null)
                setLinkCopied(false)
                void handleDelete(list.id)
              }}
            >
              <FiTrash2 size={18} aria-hidden />
              Delete
            </button>
            <button
              className={appStyles.ytActionSheetItem}
              type="button"
              onClick={() => { setSheetList(null); setLinkCopied(false) }}
              style={{ color: 'var(--text)', opacity: 0.6 }}
            >
              Cancel
            </button>
          </div>
        </>,
        document.body,
      )}
    </main>
  )
}
