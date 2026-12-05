const fs = require("fs");
const path = require("path");

const dataJSON = JSON.parse(
  fs.readFileSync(path.join(__dirname, "data.json"), "utf8"),
);

// få albums, vi får al den nødvendige information derfra:
const albumIDs = dataJSON.albums;

// output fil - kopier inserts herfra ind i Database.sql i eksamens-repo
const output = path.join(__dirname, "SQLinserts.sql");

// arrays som opbevarer data
const albumsData = [];
const artistsIDs = [];
const albumsArtistsData = [];
const artistsData = [];
const tracksData = [];

// arrays som vi opbevarer de byggede SQL statements i, printes til sidst i output
// const builtAlbumData = [];
// const builtArtistData = [];
// const builtAlbumData = [];
// const builtAlbumsArtistsData = [];

// genanvendelig byg SQL funktion:

function buildSQL(tableName, columns, rows) {
  const builtSQL = [`INSERT INTO ${tableName}(${columns})`];
  rows.forEach((row) => {
    const leftBracket = builtSQL.length > 1 ? "    (" : "VALUES (";
    const rightBracket = builtSQL.length === rows.length ? ");" : "),";
    builtSQL.push(leftBracket + row.join(", ") + rightBracket);
  });
  return builtSQL;
}

async function getAlbumData(id) {
  const url = "https://api.deezer.com/album/" + id;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`res status: ${res.status}`);
    }
    const album = await res.json();
    // deezer returnere errors i status 200 AF EN ELLER ANDEN GRUND
    if (album.error) {
      throw new Error(album.error.message);
    }

    const title = `"${album.title}"`;
    const artist = album.artist.id;
    // tager genre id
    const genre = album.genres.data[0].id;
    albumsData.push([id, title, genre]);
    artistsIDs.push(artist);
    albumsArtistsData.push([id, artist]);

    // const leftBracket = insertSQL.length > 1 ? "(" : "VALUES (";
    // const rightBracket = insertSQL.length === IDs.length ? ");" : "),";
  } catch (error) {
    if (error.message === "Quota limit exceeded") {
      console.log("quota reached. retrying in 6secs...");
      await new Promise((resolve) => setTimeout(resolve, 6000));
      return getAlbumCovers(id);
    } else {
      console.error(`id ${id}: ${error.message}`);
      return null;
    }
  }
}
async function main() {
  for (const id of albumIDs) {
    await getAlbumData(id);
  }
  console.log("artistsIDs:");
  console.log(artistsIDs);
  const builtAlbumData = buildSQL("albums", "id, name, genre", albumsData);
  console.log("builtAlbumData:");
  console.log(builtAlbumData);
  const builtAlbumsArtistsData = buildSQL(
    "album_artists",
    "album, artist",
    albumsArtistsData,
  );
  console.log("builtAlbumsArtistsData:");
  console.log(builtAlbumsArtistsData);
}
main();
