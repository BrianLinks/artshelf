import { api, loadCategories } from "../api";
import { MediaTile } from "../components/MediaTile";
import { ErrorNotice, Loading } from "../components/Notice";
import { ListingGrid } from "../components/ListingCard";
import { useAsync } from "../hooks";
import { humanizeSlug } from "../lib/format";
import { href } from "../lib/router";
import type { ArtistProfile, Listing } from "../lib/types";

export function HomePage() {
  const latest = useAsync(() => api.get<{ listings: Listing[] }>("/search", { limit: 8, sort: "newest" }), []);
  const artists = useAsync(() => api.get<{ artists: ArtistProfile[] }>("/artists", { tier: "premium", limit: 6 }), []);
  const categories = useAsync(loadCategories, []);

  return (
    <>
      <section className="hero">
        <h1>ArtShelf</h1>
        <p>Original artwork, licensed clearly. Browse by category, search by color, or commission something new.</p>
        <p>
          <a className="button" href={href("/search")}>
            Browse artwork
          </a>
        </p>
      </section>

      <section>
        <h2>Discover works by various authors</h2>
        {latest.loading ? <Loading /> : <ErrorNotice error={latest.error} />}
        {latest.data ? <ListingGrid listings={latest.data.listings} /> : null}
        <p>
          <a href={href("/search", { sort: "newest" })}>Explore all →</a>
        </p>
      </section>

      <section>
        <h2>Premium Artists</h2>
        {artists.data && artists.data.artists.length === 0 ? <p className="muted">No premium artists yet.</p> : null}
        <div className="grid artists">
          {artists.data?.artists.map((artist) => (
            <ArtistCard key={artist.userId} artist={artist} />
          ))}
        </div>
      </section>

      <section>
        <h2>Categories</h2>
        <p className="chips">
          {categories.data?.map((category) => (
            <a key={category.slug} className="chip" href={href("/search", { category: category.slug })}>
              {category.name}
            </a>
          ))}
        </p>
      </section>
    </>
  );
}

/** An artist's card: a strip of their newest work, then their name, specialty and the start of their bio. */
function ArtistCard({ artist }: { artist: ArtistProfile }) {
  const work = useAsync(() => api.get<{ listings: Listing[]; total: number }>("/search", { artist: artist.userId, limit: 8, sort: "newest" }), [artist.userId]);
  const initials = artist.displayName
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const total = work.data?.total;
  // Only listings with a real picture go in the strip, so a sound or video upload never leaves a blank slot.
  const previews = (work.data?.listings ?? []).filter((listing) => listing.asset.previewUrl !== null).slice(0, 3);

  return (
    <a className="card artist-card" href={href("/search", { artist: artist.userId })}>
      <div className="artist-thumbs" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${Math.max(1, previews.length)}, 1fr)` }}>
        {previews.length > 0 ? (
          previews.map((listing) => <img key={listing.id} src={listing.asset.previewUrl ?? ""} alt="" loading="lazy" />)
        ) : (
          <MediaTile mime="" title={artist.displayName} size="mini" />
        )}
      </div>
      <div className="card-body">
        <div className="artist-head">
          <span className="avatar" aria-hidden="true">
            {initials}
          </span>
          <div>
            <h3>
              {artist.displayName} {artist.tier === "premium" ? <span className="badge">Premium</span> : null}
            </h3>
            <p className="muted">{humanizeSlug(artist.specialty)}</p>
          </div>
        </div>
        <p className="bio">{artist.bio}</p>
        <p className="muted">{total === undefined ? "\u00a0" : `${total} artwork${total === 1 ? "" : "s"} · View work →`}</p>
      </div>
    </a>
  );
}
