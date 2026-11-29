namespace Features.Library.Models;

public sealed record UpsertTrackedShowRequest(
    string Id,
    string Title,
    string? PosterUrl,
    string? Network,
    string? Status,
    string? Description,
    DateTime? NextReleaseDate,
    string? ReleaseDate,
    string MediaType);

public sealed record UpdateEpisodeRequest(int Season, int Episode, bool? Watched);

public sealed record BulkUpdateEpisodeRequest(IReadOnlyList<UpdateEpisodeRequest> Episodes);

public sealed record MovieItem(
    string Id,
    string Title,
    string? PosterUrl,
    string? Description,
    string? ReleaseDate,
    bool Watched,
    string MediaType = "movie");

public sealed record UpdateMovieWatchStatusRequest(bool Watched);

public sealed record SetUpcomingMutedRequest(bool Muted);

public sealed record TvEpisodeItem(
    int Season,
    int Episode,
    string Title,
    DateTime? ReleaseDate,
    bool Watched);

public sealed record TvShowItem(
    string Id,
    string Title,
    string? PosterUrl,
    string? Status,
    string? Description,
    string? ReleaseDate,

    TvEpisodeItem? NextUserEpisode,
    TvEpisodeItem? NextAiringEpisode,
    DateTime FollowedAt,
    DateTime UpdatedAt,
    DateTime? LastSyncedAt,
    string? SyncError,
    IReadOnlyList<TvEpisodeItem> Episodes,
    string MediaType = "tv",
    bool IsUpcomingMuted = false);

public sealed record LibraryResponse<T>(
    IReadOnlyList<T> Items,
    int Length
    );

public sealed record LibraryTvShowDetailsResponse(
    TvShowItem Show,
    IReadOnlyList<TvEpisodeItem> Episodes);

public sealed record LibrarySyncItem(
    string ShowId,
    string Title,
    bool Success,
    string Message,
    DateTime SyncedAt);

public sealed record LibrarySyncResponse(
    int Total,
    int Succeeded,
    int Failed,
    IReadOnlyList<LibrarySyncItem> Items);

public sealed record LibraryStatsResponse(
    int TotalMovies,
    int TotalTvShows,
    int ShowsWithEpisodesButNotFollowed,
    DateTime? LastSyncAt,
    bool? LastSyncSucceeded,
    string? LastSyncMessage,
    IReadOnlyList<UnfollowedShowWithProgressDto> UnfollowedShowsWithProgress);

public sealed record UnfollowedShowWithProgressDto(string Id, string Title);

public sealed record UserListItemDto(
    Guid Id,
    string ItemId,
    string Title,
    string? PosterUrl,
    string? ReleaseDate,
    DateTime AddedAt,
    int Order);

public sealed record UserListDto(
    Guid Id,
    string Name,
    string? Description,
    string MediaType,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    IReadOnlyList<UserListItemDto> Items);

public sealed record CreateListRequest(string Name, string? Description, string MediaType);
public sealed record UpdateListRequest(string Name, string? Description);
public sealed record AddListItemRequest(string ItemId, string Title, string? PosterUrl, string? ReleaseDate);

public sealed record RecentEpisodeItem(
    string ShowId,
    string ShowTitle,
    string? PosterUrl,
    int Season,
    int Episode,
    string EpisodeTitle,
    DateOnly AirDate);
