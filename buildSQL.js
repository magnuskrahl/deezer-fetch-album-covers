const { generateKeySync } = require("crypto");
const fs = require("fs");
const path = require("path");

const albumrepo = fs.readFileSync(
  path.join(__dirname, "albumrepositoryupdated.txt"),
  "utf8",
);

const builtSQL = path.join(__dirname, "buildSQL.sql");

function getIDInserts(start = "~{", end = "}~") {
  const results = [];
  let pos = 0;

  while (true) {
    const startIndex = albumrepo.indexOf(start, pos);
    if (startIndex === -1) break;

    const contentStart = startIndex + start.length;
    const endIndex = albumrepo.indexOf(end, contentStart);
    if (endIndex === -1) break;

    results.push(albumrepo.slice(contentStart, endIndex));
    pos = endIndex + end.length;
  }

  return results;
}
const IDs = getIDInserts();
console.log(IDs);

const insertSQL = ["INSERT INTO album(id, title, artist, genre, cover)"];
async function buildAlbumData(id) {
  const url = "https://api.deezer.com/album/" + id;
  console.log(url);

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
    const artist = `"${album.artist.name}"`;
    const genre = `"${album.genres.data[0].name ?? `Unspecified`}"`;
    const cover = `"resources/covers/${id}.jpg"`;
    const entry = `${id}, ${title}, ${artist}, ${genre}, ${cover}`;

    const leftBracket = insertSQL.length > 1 ? "(" : "VALUES (";
    const rightBracket = insertSQL.length === IDs.length ? ");" : "),";
    insertSQL.push(leftBracket + entry + rightBracket);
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

function writeSQL(lines) {
  const start = "---buildSQLstart";
  const end = "---buildSQLend";

  const file = fs.readFileSync(builtSQL, "utf8");

  const startIdx = file.indexOf(start);
  const endIdx = file.indexOf(end);
  if (startIdx === -1 || endIdx === -1) {
    throw new Error("markers not found in buildSQL.sql");
  }

  const before = file.slice(0, startIdx + start.length);
  const after = file.slice(endIdx);

  fs.writeFileSync(
    builtSQL,
    `${before}\n${lines.join("\n")}\n${after}`,
    "utf8",
  );
}

async function main() {
  for (const id of IDs) {
    await buildAlbumData(id);
  }
  console.log(insertSQL);
  writeSQL(insertSQL);
}

main();
