"use client";

import { useContext } from "react";
import { Gallery } from "@/components/gallery";
import { TravelAdminContext } from "@/components/travel/admin-session";
import { albumTitle, type Album } from "@/lib/travel";

/** Every album, one after another: its name, how many photos it has, and the collage. */
export function AlbumList({ albums }: { albums: Album[] }) {
  const admin = useContext(TravelAdminContext);

  if (albums.length === 0) return <p className="frame empty">No photos yet.</p>;

  return albums.map((album) => (
    <section className="frame part" key={album.folder}>
      <div className="album-head">
        <h2>{albumTitle(album)}</h2>
        <span>
          {album.photos.length} {album.photos.length === 1 ? "photo" : "photos"}
        </span>
      </div>
      {admin && <admin.AlbumTools album={album} />}
      <Gallery album={album} />
    </section>
  ));
}
