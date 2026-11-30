import { useState, useEffect } from 'react'
import { useAppContext } from '../../state/AppContext'
import { Link, useNavigate } from 'react-router-dom'
import { FiLogOut } from 'react-icons/fi'
import styles from './SettingsPage.module.css'
import appStyles from '../../App.module.css'
import * as api from '../../services/api'
import type { LibrarySyncResponse, LibrarySyncItem, TvShow, LibraryMovie, ServerLogEntry } from '../../services/apiTypes'
import { ShowMediaType } from '../../services/apiTypes'

async function removeSyncFailedShow(showId: string): Promise<void> {
  await api.removeLibraryTvShow(showId)
}

function MutedShowsSection() {
  const { tvShows, unmuteShow } = useAppContext()
  const mutedShows = tvShows.filter((s) => s.isUpcomingMuted)
  const [expanded, setExpanded] = useState(false)

  if(mutedShows.length === 0) return null

  return (
    <>
      <div className={styles.progressStat}>
        <span>🔇 Muted from Upcoming:</span>
        <button
          className={styles.progressCountButton}
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={`Show ${mutedShows.length} muted shows`}
        >
          {mutedShows.length}
        </button>
      </div>
      {expanded && (
        <ul className={styles.progressShowList} style={{ margin: '4px 0 0', paddingLeft: '20px' }}>
          {mutedShows.map((show) => (
            <li key={show.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span style={{ fontWeight: 500 }}>{show.title}</span>
              <button
                className={appStyles.secondaryButton}
                type="button"
                style={{ padding: '4px 10px', fontSize: '0.8rem', whiteSpace: 'nowrap', minHeight: '28px', height: '28px' }}
                onClick={() => void unmuteShow(show.id)}
              >
                Unmute
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function SyncFailedShowsSection() {
  const { tvShows, refresh } = useAppContext()
  const failedShows = tvShows.filter((s) => s.syncError)
  const [expanded, setExpanded] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)

  if(failedShows.length === 0) return null

  async function handleRemove(showId: string) {
    setRemovingId(showId)
    setRemoveError(null)
    try {
      await removeSyncFailedShow(showId)
      await refresh()
    } catch(e) {
      setRemoveError(e instanceof Error ? e.message : 'Failed to remove show')
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <section className={`${styles.settingsCard} ${appStyles.wideCard}`}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <strong>⚠️ Sync Failed Shows:</strong>
          <button
            className={styles.progressCountButton}
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
          >
            {failedShows.length}
          </button>
        </div>
        <p style={{ marginTop: '4px' }}>These shows could not be synced from TMDb (e.g. 404 not found). You can view details or remove them from your library.</p>
      </div>
      {expanded && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
          {failedShows.map((show) => (
            <li key={show.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'space-between' }}>
                <Link
                  to={`/show/${encodeURIComponent(show.id)}`}
                  style={{ fontWeight: 500, color: 'inherit', textDecoration: 'none' }}
                >
                  {show.title}
                </Link>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Link
                    to={`/show/${encodeURIComponent(show.id)}`}
                    className={appStyles.secondaryButton}
                    style={{ padding: '6px 12px', fontSize: '0.85rem', whiteSpace: 'nowrap', textDecoration: 'none' }}
                  >
                    Open
                  </Link>
                  <button
                    className={appStyles.secondaryButton}
                    type="button"
                    style={{ padding: '6px 12px', fontSize: '0.85rem', whiteSpace: 'nowrap', color: '#ef4444', borderColor: '#ef4444' }}
                    disabled={removingId === show.id}
                    onClick={() => void handleRemove(show.id)}
                  >
                    {removingId === show.id ? 'Removing…' : 'Remove'}
                  </button>
                </div>
              </div>
              {show.syncError && (
                <span style={{ fontSize: '0.78rem', color: 'var(--text)', opacity: 0.6 }}>{show.syncError}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {removeError && <p style={{ color: '#ef4444', margin: '4px 0 0' }}>{removeError}</p>}
    </section>
  )
}

export default function SettingsPage() {
  const { settings, toggleSetting, updateSetting, tvShows, refresh, username, logout } = useAppContext()
  const navigate = useNavigate()
  const [syncLoading, setSyncLoading] = useState(false)
  const [syncResult, setSyncResult] = useState<LibrarySyncResponse | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [stats, setStats] = useState<import('../../services/apiTypes').LibraryStats | null>(null)
  const [showUnfollowedProgress, setShowUnfollowedProgress] = useState(false)
  const [diagnosticsUnlocked, setDiagnosticsUnlocked] = useState(() => api.hasDiagnosticsUnlock())
  const [diagnosticsPassword, setDiagnosticsPassword] = useState('')
  const [diagnosticsError, setDiagnosticsError] = useState<string | null>(null)
  const [logs, setLogs] = useState<ServerLogEntry[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [removingShowId, setRemovingShowId] = useState<string | null>(null)

  useEffect(() => {
    api.getLibraryStats().then(setStats)
  }, [])

  const loadLogs = async () => {
    setDiagnosticsError(null)
    setLogsLoading(true)
    try { setLogs(await api.getServerLogs()) } catch(error) { setDiagnosticsError(error instanceof Error ? error.message : 'Could not load server logs') }
    finally { setLogsLoading(false) }
  }

  const unlockDiagnostics = async () => {
    setDiagnosticsError(null)
    try {
      await api.unlockDiagnostics(diagnosticsPassword)
      setDiagnosticsPassword('')
      setDiagnosticsUnlocked(true)
    } catch(error) { setDiagnosticsError(error instanceof Error ? error.message : 'Could not unlock diagnostics') }
  }

  const downloadLogs = () => {
    const text = logs.map((entry) => `[${new Date(entry.timestamp).toLocaleString()}] ${entry.level} ${entry.category}: ${entry.message}${entry.exception ? `\n${entry.exception}` : ''}`).join('\n')
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `nextio-server-logs-${new Date().toISOString().slice(0, 10)}.txt`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const handleSync = async (throwOnFailure = false): Promise<LibrarySyncResponse | null> => {
    setSyncLoading(true)
    setSyncError(null)
    setDiagnosticsError(null)
    try {
      const result = await api.syncLibrary()
      setSyncResult(result)
      await refresh()
      const nextStats = await api.getLibraryStats()
      setStats(nextStats)
      if(throwOnFailure && result.failed > 0) {
        throw new Error(`Metadata sync failed for ${result.failed} of ${result.total} shows.`)
      }
      return result
    } catch(error) {
      setSyncError(error instanceof Error ? error.message : 'Sync failed')
      if(throwOnFailure) throw error
      return null
    } finally {
      setSyncLoading(false)
    }
  }

  const [exportLoading, setExportLoading] = useState(false)
  const [importLoading, setImportLoading] = useState(false)
  const [importResult, setImportResult] = useState<string | null>(null)

  type ExportEpisode = { season: number; episode: number; watched: boolean; }
  type ExportShow = { id: string; title: string; status?: string; episodes: ExportEpisode[], posterUrl: string }
  type ExportMovie = { id: string; title: string; posterUrl?: string, releaseDate?: string, watched?: boolean }
  type ExportFile = { tvShows: ExportShow[]; movies: ExportMovie[] }

  const handleExport = async (format: 'json' | 'couchmoney-csv' | 'letterboxd-csv' = 'json') => {
    setExportLoading(true)
    try {
      const [tvDetails, movieLibrary] = await Promise.all([
        Promise.all(tvShows.map((s) => api.getLibraryTvShow(s.id))),
        api.getLibrary<LibraryMovie>(ShowMediaType.Movie),
      ])

      const dateStr = new Date().toISOString().slice(0, 10)

      if(format === 'letterboxd-csv') {
        // Letterboxd format: Title,Year,WatchedDate
        let csv = 'Title,Year\n'
        for(const movie of movieLibrary.items) {
          const year = movie.releaseDate ? movie.releaseDate.slice(0, 4) : ''
          const escapedTitle = `"${movie.title.replace(/"/g, '""')}"`
          csv += `${escapedTitle},${year}\n`
        }
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `nextio-letterboxd-${dateStr}.csv`
        a.click()
        URL.revokeObjectURL(url)
        await api.recordLibraryExport()
        return
      }

      if(format === 'couchmoney-csv') {
        // Trakt / Couchmoney compatible history: tmdb_id,title,type,watched
        let csv = 'tmdb_id,title,type,watched\n'
        for(const m of movieLibrary.items) {
          const rawId = m.id.includes(':') ? m.id.split(':')[1] : m.id
          const title = `"${m.title.replace(/"/g, '""')}"`
          csv += `${rawId},${title},movie,${m.watched ? 1 : 0}\n`
        }
        for(const show of tvDetails.filter(Boolean)) {
          const rawId = show!.show.id.includes(':') ? show!.show.id.split(':')[1] : show!.show.id
          const title = `"${show!.show.title.replace(/"/g, '""')}"`
          const hasWatchedEp = show!.episodes.some(e => e.watched)
          csv += `${rawId},${title},show,${hasWatchedEp ? 1 : 0}\n`
        }
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `nextio-recommendations-${dateStr}.csv`
        a.click()
        URL.revokeObjectURL(url)
        await api.recordLibraryExport()
        return
      }

      const data = {
        exportedAt: new Date().toISOString(),
        totalShows: tvDetails.length,
        totalMovies: movieLibrary.items.length,
        tvShows: tvDetails.filter(Boolean).map((d) => ({
          id: d!.show.id,
          title: d!.show.title,
          status: d!.show.status,
          posterUrl: d!.show.posterUrl,
          episodes: d!.episodes.map((e) => ({ season: e.season, episode: e.episode, watched: e.watched })),
        })),
        movies: movieLibrary.items.map((m) => ({ id: m.id, title: m.title, posterUrl: m.posterUrl, releaseDate: m.releaseDate, watched: m.watched })),
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `nextio-export-${dateStr}.json`
      a.click()
      URL.revokeObjectURL(url)
      await api.recordLibraryExport()
    } finally {
      setExportLoading(false)
    }
  }

  const handleImport = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json'
    input.onchange = async () => {
      const file = input.files?.[0]
      if(!file) return
      setImportLoading(true)
      setImportResult(null)
      try {
        const text = await file.text()
        const data = JSON.parse(text) as ExportFile
        let tvCount = 0, movieCount = 0

        const waitForSyncMessage = '(NA)'
        for(const show of data.tvShows ?? []) {

          const showToAdd: TvShow = {
            id: show.id, title: show.title, mediaType: 'tv', status: waitForSyncMessage, description: waitForSyncMessage,
            episodesTotal: 0, episodesWatched: 0, posterUrl: show.posterUrl, seasons: []
          }

          await api.addLibraryTvShow(showToAdd)
          const watchedEpisodes = show.episodes?.filter((e) => e.watched) ?? []
          if(watchedEpisodes.length > 0) {
            await api.setLibraryEpisodesWatchedBulk(show.id, watchedEpisodes.map(ep => ({ season: ep.season, episode: ep.episode, watched: true })))
          }
          tvCount++
        }

        for(const movie of data.movies ?? []) {
          await api.addLibraryMovie({ id: movie.id, title: movie.title, mediaType: 'movie', posterUrl: movie.posterUrl, releaseDate: movie.releaseDate, status: waitForSyncMessage, episodesWatched: 0, episodesTotal: 0, description: waitForSyncMessage })
          if(movie.watched === true) {
            await api.setLibraryMovieWatched(movie.id, true)
          }
          movieCount++
        }

        await refresh()
        const sync = await handleSync(true)
        if(!sync) throw new Error('Metadata sync did not complete.')
        setImportResult(`Imported ${tvCount} TV show${tvCount !== 1 ? 's' : ''} and ${movieCount} movie${movieCount !== 1 ? 's' : ''}; metadata synced for ${sync.succeeded} of ${sync.total} shows.`)
      } catch(e) {
        setImportResult(`Import failed: ${e instanceof Error ? e.message : 'Invalid file'}`)
      } finally {
        setImportLoading(false)
      }
    }
    input.click()
  }

  return (
    <main className={appStyles.settingsPanel}>
      <div className={styles.settingsHeader}>
        <button className={appStyles.secondaryButton} onClick={() => navigate('/unwatched')} type="button">
          Back to tracker
        </button>
      </div>

      <div className={styles.settingsGrid}>
        <section className={styles.settingsCard}>
          <div>
            <strong>Account</strong>
            <div className={styles.accountRow}>
              <p>Signed in as {username}</p>
              <button
                className={`${appStyles.secondaryButton} ${styles.accountLogoutButton}`}
                onClick={() => {
                  logout()
                  navigate('/login')
                }}
                type="button"
              >
                <FiLogOut aria-hidden="true" />
                Log out
              </button>
            </div>
          </div>
        </section>

        <section className={`${styles.settingsCard} ${appStyles.wideCard}`}>
          <div>
            <strong>Library statistics</strong>
            {stats ? (
              <div className={styles.statsRow}>
                <div>Total Movies: <strong style={{ color: 'var(--accent)' }}>{stats.totalMovies}</strong></div>
                <div>Total TV Shows: <strong style={{ color: 'var(--accent)' }}>{stats.totalTvShows}</strong></div>
                <div className={styles.progressStat}>
                  <span>Unfollowed Shows with Progress:</span>
                  <button
                    className={styles.progressCountButton}
                    type="button"
                    onClick={() => setShowUnfollowedProgress((isVisible) => !isVisible)}
                    aria-expanded={showUnfollowedProgress}
                    aria-controls="unfollowed-shows-list"
                    aria-label={`Show ${stats.showsWithEpisodesButNotFollowed} unfollowed shows with progress`}
                    disabled={stats.showsWithEpisodesButNotFollowed === 0}
                  >
                    {stats.showsWithEpisodesButNotFollowed}
                  </button>
                </div>
                <MutedShowsSection />
                <ul
                  className={styles.progressShowList}
                  id="unfollowed-shows-list"
                  hidden={!showUnfollowedProgress}
                >
                  {stats.unfollowedShowsWithProgress.map((show) => (
                    <li key={show.id}>
                      <Link className={styles.progressShowLink} to={`/show/${encodeURIComponent(show.id)}`}>{show.title}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p>Loading statistics...</p>
            )}
          </div>
        </section>

        <div className={`${styles.togglesRow} ${appStyles.wideCard}`}>
          <label className={`${styles.settingsCard} ${styles.toggleCard}`}>
            <strong>Dark mode</strong>
            <button className={`${appStyles.primaryButton} ${styles.miniButton}`} onClick={() => void toggleSetting('darkMode')} type="button">
              {settings?.darkMode ? 'On' : 'Off'}
            </button>
          </label>

          <label className={`${styles.settingsCard} ${styles.toggleCard}`}>
            <strong>NSFW Content</strong>
            <button className={`${appStyles.primaryButton} ${styles.miniButton}`} onClick={() => void toggleSetting('nsfwEnabled')} type="button">
              {settings?.nsfwEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </label>
        </div>

        <section className={styles.settingsCard}>
          <div>
            <strong>Upcoming view</strong>
            <p>Default layout mode when viewing upcoming releases.</p>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              className={settings?.defaultUpcomingView === 'calendar' ? appStyles.secondaryButton : appStyles.primaryButton}
              onClick={() => void updateSetting('defaultUpcomingView', 'list')}
              type="button"
              style={{ minHeight: '38px', padding: '8px 14px' }}
            >
              List
            </button>
            <button
              className={settings?.defaultUpcomingView === 'calendar' ? appStyles.primaryButton : appStyles.secondaryButton}
              onClick={() => void updateSetting('defaultUpcomingView', 'calendar')}
              type="button"
              style={{ minHeight: '38px', padding: '8px 14px' }}
            >
              📅 Calendar
            </button>
          </div>
        </section>

        <SyncFailedShowsSection />

        <section className={`${styles.settingsCard} ${appStyles.wideCard}`}>
          <div>
            <strong>Export & Backup</strong>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button className={appStyles.secondaryButton} onClick={() => void handleExport('json')} type="button" disabled={exportLoading}>
              {exportLoading ? 'Exporting…' : 'Export JSON Backup'}
            </button>
            <button className={appStyles.secondaryButton} onClick={() => void handleExport('couchmoney-csv')} type="button" disabled={exportLoading} title="Optimized for Couchmoney, Trakt, and Simkl recommendation feeds">
              📊 Couchmoney / Trakt CSV
            </button>
            <button className={appStyles.secondaryButton} onClick={() => void handleExport('letterboxd-csv')} type="button" disabled={exportLoading} title="Letterboxd compatible diary/watchlist CSV">
              🎬 Letterboxd CSV
            </button>
          </div>
        </section>

        <section className={`${styles.settingsCard} ${appStyles.wideCard}`}>
          <div>
            <strong>Server SQLite Backups</strong>
            <p>Automated rolling backups run weekly (keeping the latest 2 snapshots in <code>/backups</code>). You can also trigger an immediate server backup snapshot.</p>
          </div>
          <button
            className={appStyles.secondaryButton}
            onClick={async () => {
              try {
                const res = await api.triggerBackup()
                alert(`Backup created successfully: ${res.backupFile}`)
              } catch(e) {
                alert(`Backup failed: ${e instanceof Error ? e.message : 'Unknown error'}`)
              }
            }}
            type="button"
            disabled={!diagnosticsUnlocked}
          >
            💾 Create Server Snapshot Now
          </button>
        </section>

        <section className={`${styles.settingsCard} ${appStyles.wideCard}`}>
          <div>
            <strong>Import library</strong>
            <p>Restore from a previously exported JSON file. Existing entries will not be duplicated.</p>
          </div>
          <button className={appStyles.secondaryButton} onClick={handleImport} type="button" disabled={importLoading || !diagnosticsUnlocked}>
            {importLoading ? 'Importing…' : 'Import JSON'}
          </button>
          {importResult && <p>{importResult}</p>}
        </section>

        <section className={`${styles.settingsCard} ${appStyles.wideCard}`}>
          <div>
            <strong>Library sync</strong>
            <p>Force a manual TMDb refresh for tracked shows</p>
            {stats && (
              <div style={{ marginTop: '10px', fontSize: '0.9rem', borderLeft: '3px solid ' + (stats.lastSyncSucceeded ? '#22c55e' : stats.lastSyncSucceeded === false ? '#ef4444' : 'var(--border)'), paddingLeft: '10px' }}>
                <strong>Last sync status:</strong>{' '}
                {stats.lastSyncSucceeded === true ? (
                  <span style={{ color: '#22c55e' }}>🟢 Success</span>
                ) : stats.lastSyncSucceeded === false ? (
                  <span style={{ color: '#ef4444' }}>🔴 Error</span>
                ) : (
                  <span>Never run</span>
                )}
                {stats.lastSyncAt && (
                  <span style={{ marginLeft: '10px', color: 'var(--text)' }}>
                    ({new Date(stats.lastSyncAt).toLocaleString()})
                  </span>
                )}
                {stats.lastSyncMessage && (() => {
                  const match = stats.lastSyncMessage.match(/ShowId:\s*([^\s,\)]+)/i)
                  const failedShowId = match ? match[1] : null
                  return (
                    <div style={{ margin: '6px 0 0' }}>
                      <p style={{ margin: 0, fontStyle: 'italic', color: 'var(--text)' }}>
                        {stats.lastSyncMessage}
                      </p>
                      {failedShowId && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                          <Link
                            to={`/show/${encodeURIComponent(failedShowId)}`}
                            className={appStyles.secondaryButton}
                            style={{ padding: '4px 10px', fontSize: '0.8rem', textDecoration: 'none' }}
                          >
                            Open show
                          </Link>
                          <button
                            className={appStyles.secondaryButton}
                            type="button"
                            style={{ padding: '4px 10px', fontSize: '0.8rem', color: '#ef4444', borderColor: '#ef4444' }}
                            disabled={removingShowId === failedShowId}
                            onClick={async () => {
                              setRemovingShowId(failedShowId)
                              try {
                                await removeSyncFailedShow(failedShowId)
                                await refresh()
                                const nextStats = await api.getLibraryStats()
                                setStats(nextStats)
                              } catch(e) {
                                setSyncError(e instanceof Error ? e.message : 'Failed to remove show')
                              } finally {
                                setRemovingShowId(null)
                              }
                            }}
                          >
                            {removingShowId === failedShowId ? 'Removing…' : 'Remove show'}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })()}
              </div>
            )}
          </div>
          <button className={appStyles.primaryButton} onClick={() => void handleSync()} type="button" disabled={syncLoading || !diagnosticsUnlocked}>
            {syncLoading ? 'Syncing...' : 'Sync now'}
          </button>
          {syncError && <p>{syncError}</p>}
          {syncResult && (
            <div>
              <p>{`Total: ${syncResult.total}, Succeeded: ${syncResult.succeeded}, Failed: ${syncResult.failed}`}</p>
              <ul>
                {syncResult.items.map((item: LibrarySyncItem) => (
                  <li key={`${item.showId}-${item.syncedAt}`} style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '4px' }}>
                    <span>
                      <strong>{item.title}</strong> {item.success ? 'synced' : 'failed'}: {item.message}
                    </span>
                    {!item.success && (
                      <button
                        className={appStyles.secondaryButton}
                        type="button"
                        disabled={removingShowId === item.showId}
                        style={{ padding: '4px 10px', fontSize: '0.8rem' }}
                        onClick={async () => {
                          setRemovingShowId(item.showId)
                          try {
                            await removeSyncFailedShow(item.showId)
                            await refresh()
                            setSyncResult((prev) => prev ? {
                              ...prev,
                              items: prev.items.filter((i) => i.showId !== item.showId),
                              total: prev.total - 1,
                              failed: prev.failed - 1,
                            } : prev)
                          } catch(e) {
                            setSyncError(e instanceof Error ? e.message : 'Failed to remove show')
                          } finally {
                            setRemovingShowId(null)
                          }
                        }}
                      >
                        {removingShowId === item.showId ? 'Removing…' : 'Remove'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section style={{ marginTop: '10px' }} className={`${styles.settingsCard} ${appStyles.wideCard}`}>
          <div className={styles.logsHeader}>
            <div><strong>Server logs</strong></div>
            <div className={styles.diagnosticsUnlock}>
              {diagnosticsUnlocked ? (
                <>
                  <button className={appStyles.secondaryButton} onClick={() => void loadLogs()} type="button" disabled={logsLoading}>{logsLoading ? 'Loading...' : 'Load logs'}</button>
                  <button className={appStyles.secondaryButton} onClick={downloadLogs} type="button" disabled={!logs.length}>Download</button>
                  <button className={appStyles.secondaryButton} onClick={() => {
                    api.clearDiagnosticsUnlock()
                    setDiagnosticsUnlocked(false)
                    setDiagnosticsError(null)
                    setLogs([])
                  }} type="button">admin password</button>
                </>
              ) : (
                <>
                  <input type="password" value={diagnosticsPassword} onChange={(event) => setDiagnosticsPassword(event.target.value)} placeholder="Server admin password" aria-label="Server admin password" />
                  <button className={appStyles.primaryButton} onClick={() => void unlockDiagnostics()} type="button" disabled={!diagnosticsPassword}>Unlock diagnostics</button>
                </>
              )}
            </div>
          </div>
          {diagnosticsError && <p className={styles.diagnosticsError} role="alert">{diagnosticsError}</p>}
          <pre className={styles.logViewer}>{logs.length ? logs.map((entry) => `[${new Date(entry.timestamp).toLocaleString()}] ${entry.level} ${entry.category}: ${entry.message}${entry.exception ? `\n${entry.exception}` : ''}`).join('\n') : ''}</pre>
        </section>
      </div>
    </main>
  )
}
