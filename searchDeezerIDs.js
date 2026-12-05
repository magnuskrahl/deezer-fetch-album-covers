const fs = require("fs");
const path = require("path");

const file = fs
  .readFileSync(path.join(__dirname, "albumrepository.txt"), "utf8")
  .toLowerCase()
  .trim();

const updatedFile = [];

// printes i dataJSON som albums:
const toDataJSON = [];

async function getDeezerID(url, entry) {
  console.log("trying URL: " + url);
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
    if (!data.total > 0) {
      throw new Error(`intet album fundet`);
    }

    return data.data[0].id;
  } catch (error) {
    updatedFile.push(entry);
    if (error.message === "Quota limit exceeded") {
      console.log("quota reached. retrying in 6secs...");
      await new Promise((resolve) => setTimeout(resolve, 6000));
      return getDeezerID(url, entry);
    } else {
      console.error(`entry "${entry}": ${error.message}`);
      return null;
    }
  }
}

const lines = file.split("\n").map((line) => line.trim());
// console.log(lines);

async function main() {
  for (const entry of lines) {
    if (
      !(
        entry.indexOf("~{") != -1 && entry.indexOf("}~") != -1
      ) /*hvis intet ID allerede er hentet*/
    ) {
      let url = "https://api.deezer.com/search/album?q=";
      const isCorrect = entry.indexOf(" - ") != -1;
      if (isCorrect) {
        const artist = entry.split(" - ")[0];
        const album = entry.split(" - ")[1];
        url = url + `artist:"${artist}" album:"${album}"`;
        const gottenID = await getDeezerID(url, entry);
        if (gottenID) {
          console.log(`got ID "${gottenID}" for entry "${entry}"`);
          const updatedEntry = entry + ` ~{${gottenID}}~`;
          console.log("updated entry: " + updatedEntry);
          //erstat nuværende linje med updatedEntry
          updatedFile.push(updatedEntry);

          //print til data objekt
          toDataJSON.push(gottenID);
        }
      } else {
        console.log(`"${entry}" mangler kunstnernavn eller albumnavn!`);
        console.log('korrekt syntax: "[kunstner] - [album]"');
        updatedFile.push(entry);
      }
    } else {
      console.log("entry allerede formatteret med ~{id}~...");
      updatedFile.push(entry);
    }
  }
  console.log("opdateret fil:");
  console.log(updatedFile);
  const outPath = path.join(__dirname, "albumrepositoryupdated.txt");
  fs.writeFileSync(outPath, updatedFile.join("\n"), "utf8");
  console.log(`opdateret fil skrevet til ${outPath}`);

  const dataPath = path.join(__dirname, "data.json");
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  data.albums = toDataJSON;
  fs.writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  console.log(`albums skrevet til ${dataPath}`);
}
main();
