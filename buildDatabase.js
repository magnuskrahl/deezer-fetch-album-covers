const fs = require("fs");
const path = require("path");

const dataJSON = JSON.parse(
  fs.readFileSync(path.join(__dirname, "data.json"), "utf8"),
);

// harcoded ID'er som min searchDeezerIDs.js ikke kunne finde
const hardcodedIDs = [
  15174133,
  // 15174133 er Thundercat's Drunk... searchDeezerIDs.js havde problemer med at finde den,
  // men den SKAL inkluderes :^)
];

// få albums, vi får al den nødvendige information derfra:
const albumIDs = [...dataJSON.albums, ...hardcodedIDs] || [];

// output fil - kopier inserts herfra ind i Database.sql i eksamens-repo
const output = path.join(__dirname, "SQLinserts.sql");

// arrays som opbevarer data
const albumsData = [];
const albumsArtistsData = [];
const albumsFeaturesData = [];
const artistsData = [];
const tracksData = [];
const tracksArtistsData = [];
const tracksFeaturesData = [];

const artistIDs = new Set();
const albumIDsProcessed = new Set();
const trackIDsProcessed = new Set();

function buildSQL(tableName, columns, rows) {
  if (rows.length === 0) {
    return [];
  }

  const builtSQL = [`INSERT INTO ${tableName} (${columns})`];
  rows.forEach((row) => {
    const leftBracket = builtSQL.length > 1 ? "    (" : "VALUES (";
    const rightBracket = builtSQL.length === rows.length ? ");" : "),";
    builtSQL.push(
      leftBracket +
        row.map((value) => sqlValue(value)).join(", ") +
        rightBracket,
    );
  });
  return builtSQL;
}

function sqlValue(value) {
  if (value === null || value === undefined) {
    return "NULL";
  }
  if (typeof value === "number") {
    return String(value);
  }
  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function getJSON(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`res status: ${res.status}`);
    }

    const data = await res.json();
    // deezer returnere errors i status 200 AF EN ELLER ANDEN GRUND
    if (data.error) {
      throw new Error(data.error.message);
    }
    return data;
  } catch (error) {
    if (error.message === "Quota limit exceeded") {
      console.log("quota reached. retrying in 6secs...");
      await new Promise((resolve) => setTimeout(resolve, 6000));
      return getJSON(url);
    }
    throw error;
  }
}

async function getAlbumTracks(id) {
  console.log("getting tracks for album id : " + id);
  let url = `https://api.deezer.com/album/${id}/tracks`;
  const tracks = [];

  while (url) {
    const response = await getJSON(url);
    tracks.push(...response.data);
    url = response.next;
  }

  return tracks;
}

function addArtist(artist) {
  if (!artist || artist.id === undefined || artist.id === null) {
    return;
  }

  if (artistIDs.has(artist.id)) {
    return;
  }

  artistIDs.add(artist.id);
  artistsData.push([artist.id, artist.name]);
}

async function getAlbumData(id) {
  console.log("getting data for album id: " + id);
  if (albumIDsProcessed.has(id)) {
    return;
  }

  try {
    const album = await getJSON(`https://api.deezer.com/album/${id}`);
    const albumTracks = await getAlbumTracks(id);
    const tracks = [];
    const tracksArtists = [];
    const tracksFeatures = [];
    const mainArtistsByID = new Map();
    const albumFeatureIDs = new Set();
    const albumTrackIDs = new Set();

    for (const trackSummary of albumTracks) {
      if (
        albumTrackIDs.has(trackSummary.id) ||
        trackIDsProcessed.has(trackSummary.id)
      ) {
        continue;
      }
      albumTrackIDs.add(trackSummary.id);

      let track = trackSummary;
      let contributors = [];

      try {
        console.log("getting track with id: " + trackSummary.id);
        track = await getJSON(
          `https://api.deezer.com/track/${trackSummary.id}`,
        );
        contributors = track.contributors || [];
      } catch (error) {
        console.error(`track id ${trackSummary.id}: ${error.message}`);
      }

      const mainArtists = contributors.filter(
        (contributor) => contributor.role === "Main",
      );
      if (mainArtists.length === 0) {
        const mainArtist = track.artist || trackSummary.artist;
        if (mainArtist) {
          mainArtists.push(mainArtist);
        }
      }

      const mainArtistIDs = new Set();
      for (const artist of mainArtists) {
        if (!artist || artist.id === undefined || artist.id === null) {
          continue;
        }
        addArtist(artist);
        if (mainArtistIDs.has(artist.id)) {
          continue;
        }
        mainArtistIDs.add(artist.id);
        tracksArtists.push([artist.id, trackSummary.id]);
      }
      for (const artistID of mainArtistIDs) {
        mainArtistsByID.set(artistID, (mainArtistsByID.get(artistID) || 0) + 1);
      }

      const featureIDs = new Set();
      for (const contributor of contributors) {
        if (
          (contributor.role !== "Featured" && contributor.role !== "Feature") ||
          contributor.id === undefined ||
          contributor.id === null
        ) {
          continue;
        }
        addArtist(contributor);
        featureIDs.add(contributor.id);
      }
      for (const featureID of featureIDs) {
        tracksFeatures.push([featureID, trackSummary.id]);
        albumFeatureIDs.add(featureID);
      }

      addArtist(track.artist || trackSummary.artist);
      tracks.push([
        trackSummary.id,
        id,
        track.title || trackSummary.title,
        track.explicit_lyrics === undefined
          ? Boolean(trackSummary.explicit_lyrics)
          : Boolean(track.explicit_lyrics),
        track.duration === undefined ? trackSummary.duration : track.duration,
      ]);
    }

    const genre = album.genres?.data?.[0]?.id ?? 0;
    albumsData.push([id, album.title, genre]);
    addArtist(album.artist);

    for (const [artistID, trackCount] of mainArtistsByID) {
      if (tracks.length > 0 && trackCount >= tracks.length * 0.7) {
        albumsArtistsData.push([artistID, id]);
      }
    }
    for (const featureID of albumFeatureIDs) {
      albumsFeaturesData.push([featureID, id]);
    }
    tracksData.push(...tracks);
    tracksArtistsData.push(...tracksArtists);
    tracksFeaturesData.push(...tracksFeatures);
    tracks.forEach((track) => trackIDsProcessed.add(track[0]));
    albumIDsProcessed.add(id);
  } catch (error) {
    console.error(`id ${id}: ${error.message}`);
  }
}

async function main() {
  for (const id of albumIDs) {
    await getAlbumData(id);
  }

  const builtSQL = [
    ...buildSQL("artists", "id, name", artistsData),
    ...buildSQL("albums", "id, name, genre", albumsData),
    ...buildSQL("tracks", "id, album, name, explicit, duration", tracksData),
    ...buildSQL("album_artists", "artist, album", albumsArtistsData),
    ...buildSQL("album_features", "feature, album", albumsFeaturesData),
    ...buildSQL("track_artists", "artist, track", tracksArtistsData),
    ...buildSQL("track_features", "feature, track", tracksFeaturesData),
  ];

  fs.writeFileSync(output, builtSQL.join("\n"), "utf8");
  console.log(`SQLinserts.sql written with ${albumsData.length} albums.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
