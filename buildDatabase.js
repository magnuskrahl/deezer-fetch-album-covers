const fs = require("fs");
const path = require("path");

const dataJSON = JSON.parse(
  fs.readFileSync(path.join(__dirname, "data.json"), "utf8"),
);

// hardcoded ID'er som min searchDeezerIDs.js ikke kunne finde
const hardcodedIDs = [
  15174133,
  // 15174133 er Thundercat's Drunk... searchDeezerIDs.js havde problemer med at finde den,
  // men den SKAL inkluderes :^)
  70487632,
  // 70487632 er the velvet underground - the velvet underground & nico 45th anniversery
  1067321811,
  // mietze conte's "(L)ove(I)s(F)or(E)veryone"
];

// få albums, vi får al den nødvendige information derfra:
const albumIDs = [...dataJSON.albums, ...hardcodedIDs] || [];

// output fil - kopier inserts herfra ind i Database.sql i eksamens-repo
const output = path.join(__dirname, "SQLinserts.sql");
const imageDataOutput = path.join(__dirname, "imageData.json");

// arrays som opbevarer data
const albumsData = [];
const albumsArtistsData = [];
const albumsFeaturesData = [];
const artistsData = [];
const tracksData = [];
const tracksArtistsData = [];
const tracksFeaturesData = [];

// id increments så auto generated ID's ikke går overens med sample data
let albumIncr = 0;
let artistIncr = 0;
let trackIncr = 0;

const artistIDMap = new Map();
const albumIDMap = new Map();
const deezerGenreIDs = new Map([
  [0, 1],
  [132, 2],
  [116, 3],
  [152, 4],
  [113, 5],
  [165, 6],
  [85, 7],
  [106, 8],
  [466, 9],
  [144, 10],
  [129, 11],
  [98, 12],
  [173, 13],
  [464, 14],
  [169, 15],
  [2, 16],
  [16, 17],
  [153, 18],
  [75, 19],
  [95, 20],
  [81, 21],
  [197, 22],
]);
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
    // deezer returnerer errors i status 200 AF EN ELLER ANDEN GRUND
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
    return null;
  }

  if (artistIDMap.has(artist.id)) {
    return artistIDMap.get(artist.id);
  }

  const artistID = ++artistIncr;
  artistIDMap.set(artist.id, artistID);
  artistsData.push([artistID, artist.name]);
  return artistID;
}

function getGenreID(genre) {
  if (!genre || genre.id === undefined || genre.id === null) {
    return null;
  }

  const genreID = deezerGenreIDs.get(Number(genre.id));
  if (genreID === undefined) {
    throw new Error(`Unknown Deezer genre id: ${genre.id}`);
  }
  return genreID;
}

async function getAlbumData(id) {
  console.log("getting data for album id: " + id);
  if (albumIDsProcessed.has(id)) {
    return;
  }

  try {
    const album = await getJSON(`https://api.deezer.com/album/${id}`);
    const albumTracks = await getAlbumTracks(id);
    const albumID = albumIncr + 1;
    const tracks = [];
    const processedTrackIDs = [];
    const tracksArtists = [];
    const tracksFeatures = [];
    const mainArtistsByID = new Map();
    const albumFeatureIDs = new Set();
    const albumTrackIDs = new Set();

    for (const [trackOrder, trackSummary] of albumTracks.entries()) {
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
        const artistID = addArtist(artist);
        if (mainArtistIDs.has(artistID)) {
          continue;
        }
        mainArtistIDs.add(artistID);
        tracksArtists.push([artistID, trackIncr + tracks.length + 1]);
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
        featureIDs.add(addArtist(contributor));
      }
      for (const featureID of featureIDs) {
        tracksFeatures.push([featureID, trackIncr + tracks.length + 1]);
        albumFeatureIDs.add(featureID);
      }

      addArtist(track.artist || trackSummary.artist);
      tracks.push([
        trackIncr + tracks.length + 1,
        albumID,
        track.title || trackSummary.title,
        track.explicit_lyrics === undefined
          ? Boolean(trackSummary.explicit_lyrics)
          : Boolean(track.explicit_lyrics),
        track.duration === undefined ? trackSummary.duration : track.duration,
        trackOrder + 1,
      ]);
      processedTrackIDs.push(trackSummary.id);
    }

    const genre = getGenreID(album.genres?.data?.[0] ?? { id: 0 });
    albumsData.push([albumID, album.title, genre]);
    albumIDMap.set(id, albumID);
    albumIncr += 1;
    addArtist(album.artist);

    for (const [artistID, trackCount] of mainArtistsByID) {
      if (tracks.length > 0 && trackCount >= tracks.length * 0.7) {
        albumsArtistsData.push([artistID, albumID]);
      }
    }
    for (const featureID of albumFeatureIDs) {
      albumsFeaturesData.push([featureID, albumID]);
    }
    tracksData.push(...tracks);
    tracksArtistsData.push(...tracksArtists);
    tracksFeaturesData.push(...tracksFeatures);
    processedTrackIDs.forEach((trackID) => trackIDsProcessed.add(trackID));
    trackIncr += tracks.length;
    albumIDsProcessed.add(id);
  } catch (error) {
    console.error(`id ${id}: ${error.message}`);
  }
}

function getTableTemplate() {
  return /*sql*/ `
BEGIN;

-- byg tabeller:
----------------
CREATE TABLE artists
(
   -- start ved ${artistIncr + 1}, da sample data allerede har ID'er fra 1 til ${artistIncr}
    id int GENERATED BY DEFAULT AS IDENTITY (START WITH ${artistIncr + 1}) PRIMARY KEY,
    name VARCHAR NOT NULL,
    avatar VARCHAR
    -- kunstner's evt. "profilbillede"; URL/lokalt link

);

CREATE TABLE genres
(
    id   bigint PRIMARY KEY,
    name VARCHAR NOT NULL
);

CREATE TABLE albums
(
    -- samme id situation som artists
    id int GENERATED BY DEFAULT AS IDENTITY (START WITH ${albumIncr + 1}) PRIMARY KEY,
    name VARCHAR NOT NULL,
    genre bigint references genres (id),
    cover VARCHAR
    -- samme situation som artists.avatar

);

CREATE TABLE tracks
(
    -- samme id situation som artists og albums; you get it now :P
    id int GENERATED BY DEFAULT AS IDENTITY (START WITH ${trackIncr + 1}) PRIMARY KEY,
    -- tracks skal have et album -- singles vil teknisk set være et album af 1, single status handles af backend
    album bigint NOT NULL REFERENCES albums (id) ON DELETE CASCADE,
    name VARCHAR NOT NULL,
    -- slemme ord?
    explicit boolean NOT NULL DEFAULT false,
    -- sangens længde i sekunder
    duration int NOT NULL,
    -- rækkefølgen af tracks på album
    track_order int NOT NULL,
    -- backenden skal sørge for at generere track_order for tracks
    UNIQUE (album, track_order) DEFERRABLE INITIALLY DEFERRED
    -- track_order er unik for hvert album, men tjekkes først ved COMMIT,
    -- så rækkefølgen kan omarrangeres (fx bytte to tracks) midt i en transaktion

);

CREATE TABLE track_artists
(
    artist bigint references artists (id) on delete cascade not null,
    -- slettes kunstneren slettes alle referencer til kunstneren på tracks
    track bigint references tracks (id) on delete cascade not null,
    -- slettes track, så slettes alle kunstner relations til track
    primary key (artist, track)
);

CREATE TABLE track_features
(
    -- for features som ikke er hovedkunstnere
    feature bigint references artists (id) on delete cascade not null,
    -- slettes kunstneren slettes alle referencer til kunstneren på tracks
    track bigint references tracks (id) on delete cascade not null,
    -- slettes track, så slettes alle kunstner relations til track
    primary key (feature, track)
);


CREATE TABLE album_artists
(
    artist bigint references artists (id) on delete cascade not null,
    -- slettes kunstneren slettes alle referencer til kunstneren på albums
    album bigint references albums (id) on delete cascade not null,
    -- slettes album, så slettes alle kunstner relations til album
    primary key (artist, album)
    -- denne arkitektur gør det muligt at have flere hovedkunstnere på et album,
    -- men i praksis vil det nok kun være 1 hovedkunstner pr. album
);

CREATE TABLE album_features
(
    -- for features som ikke er hovedkunstnere
    feature bigint references artists (id) on delete cascade not null,
    -- slettes kunstneren slettes alle referencer til kunstneren på albums
    album bigint references albums (id) on delete cascade not null,
    -- slettes album, så slettes alle kunstner relations til album
    primary key (feature, album)
);

CREATE TABLE users
(
    id int GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    -- password VARCHAR NOT NULL,
    -- login er ikke et krav, men inkluderer en comment her
    username VARCHAR NOT NULL
);

CREATE TABLE playlists
(
    id int GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    name VARCHAR NOT NULL,
    owner int references users (id) on delete cascade not null,
    is_liked boolean NOT NULL DEFAULT false
    -- is_liked viser om playlisten er brugerens "favorit" playliste;
    -- kun 1 favorit playliste pr. bruger; backend skal håndtere dette
    -- således at en bruger ikke kan slette sin favorit-playliste.

);

CREATE TABLE playlist_tracks
(
    playlist int references playlists (id) on delete cascade not null,
    track int references tracks (id) on delete cascade not null,
    primary key (playlist, track),
    -- rækkefølgen af tracks på playliste
    -- handles af backend
    track_order int NOT NULL
);

-- skab bruger:


-- enkelt bruger; skal bare have strukturen som hvis det var en multi-user app,
-- men det er ikke et krav for eksamensopgave at have flere brugere/implementere login
INSERT INTO Users (username) VALUES ('Bruger Brugersen');
-- bruger brugersen har id=1
INSERT INTO Playlists (name, owner, is_liked) VALUES ('Liked', 1, TRUE);


-- sample data (hentet fra deezer's API):
-----------------------------------------
-- hardcodede genres
INSERT INTO genres (id, name)
VALUES
    (1, 'All'),
    (2, 'Pop'),
    (3, 'Rap/Hip Hop'),
    (4, 'Rock'),
    (5, 'Dance'),
    (6, 'R&B'),
    (7, 'Alternative'),
    (8, 'Electro'),
    (9, 'Folk'),
    (10, 'Reggae'),
    (11, 'Jazz'),
    (12, 'Classical'),
    (13, 'Film/Video Games'),
    (14, 'Metal'),
    (15, 'Soul & Funk'),
    (16, 'African Music'),
    (17, 'Asian Music'),
    (18, 'Blues'),
    (19, 'Brazilian Music'),
    (20, 'Kids'),
    (21, 'Indian Music'),
    (22, 'Latin Music');
`;
}

function getDefaultLikes() {
  // laver nogle default liked tracks til brugeren, baseret på den sample data fra
  // albumrepositoryupdated.txt --- kommentarerne i SQL koden i return nedenfor
  // viser hvilke tracks som er linket til ID'erne i sample dataen (ifølge commit
  // #0f832101dfc673b964be1e6aba684cac07e4c8c2)
  return /*sql*/ `
  -- default liked tracks for vores faste bruger
  INSERT INTO playlist_tracks (playlist, track, track_order) VALUES
    -- playlist 1: "Bruger Brugersen"'s liked tracks
    (1, 1, 1), -- track ID 1: Peacebone af Animal Collective
    (1, 24, 2);
    -- track 24: "I. The Worst Guys" af Childish Gambino
    -- (bare sange jeg kan lide :^) )
  `;
}

const buildTables = async function main() {
  for (const id of albumIDs) {
    await getAlbumData(id);
  }

  const builtSQL = [
    ...getTableTemplate().split("\n"),
    ...buildSQL("artists", "id, name", artistsData),
    "--marker for setup.js til at indsætte kunstner avatar data",
    "--<GETAVIS>",
    "--<GETAVIS/>",
    ...buildSQL("albums", "id, name, genre", albumsData),
    "--marker for setup.js til at indsætte album cover data",
    "--<GETCOVERS>",
    "--<GETCOVERS/>",
    ...buildSQL(
      "tracks",
      "id, album, name, explicit, duration, track_order",
      tracksData,
    ),
    ...buildSQL("album_artists", "artist, album", albumsArtistsData),
    ...buildSQL("album_features", "feature, album", albumsFeaturesData),
    ...buildSQL("track_artists", "artist, track", tracksArtistsData),
    ...buildSQL("track_features", "feature, track", tracksFeaturesData),
    ...getDefaultLikes().split("\n"),
    "COMMIT;",
  ];

  fs.writeFileSync(output, builtSQL.join("\n"), "utf8");
  fs.writeFileSync(
    imageDataOutput,
    `${JSON.stringify(
      {
        albumIDs: Object.fromEntries(
          [...albumIDMap].map(([deezerID, customID]) => [customID, deezerID]),
        ),
        artistIDs: Object.fromEntries(
          [...artistIDMap].map(([deezerID, customID]) => [customID, deezerID]),
        ),
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  console.log(`SQLinserts.sql written with ${albumsData.length} albums.`);
};

buildTables().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
