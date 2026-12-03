const fs = require("fs");
const path = require("path");

const file = fs.readFileSync(path.join(__dirname, "sampleSQL.sql"), "utf8");
// console.log(file);
// console.log(file.replace(/\s+/g, ""));

function getIDInserts(
  start = "--Data:INSERTINTOalbum(id)VALUES(",
  end = ");--ENDOFID's",
) {
  const flatFile = file.replace(/\s+/g, "");
  const begin = flatFile.indexOf(start) + start.length;
  // console.log("begin index: " + begin);
  const stop = flatFile.indexOf(end);
  // console.log("stop index: " + stop);
  // console.log(flatFile.slice(begin, stop));
  return flatFile.slice(begin, stop).split("),(");
}

const IDs = getIDInserts();
console.log("ID's:");
console.log(IDs);

async function getAlbumCovers(id) {
  const url = "https://api.deezer.com/album/" + id;
  console.log("fetching album with ID: " + id);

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

    console.log(
      `successfully fetched album "${album.title}" by ${album.artist?.name} (id: ${id}). attempting download...`,
    );

    const coverUrl = album.cover_small.replace("56x56", "800x800");
    console.log("cover URL " + coverUrl);
    await downloadAlbumCover(coverUrl, id);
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

const fsp = require("fs/promises");

const coversPath = path.join(__dirname, "resources", "covers");

async function downloadAlbumCover(src, id) {
  const res = await fetch(src);
  if (!res.ok) {
    throw new Error(`image fetch failed: ${res.status}`);
  }

  const buffer = Buffer.from(await res.arrayBuffer());

  await fsp.mkdir(coversPath, { recursive: true }); // no-op if it already exists
  const filePath = path.join(coversPath, `${id}.jpg`);
  await fsp.writeFile(filePath, buffer);

  console.log("saved " + filePath);
}

async function main() {
  for (const id of IDs) {
    await getAlbumCovers(id);
  }
}

main();
