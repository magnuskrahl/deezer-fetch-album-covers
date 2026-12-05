simpel "værktøjskasse" som bruger deezer's offentlige API for at programmatisk søge om information angående album covers.

`searchDeezerIDs.js` læser indholdet i `albumrepository.txt` og henter ID'er fra deezer's API som matcher hvad der er skrevet. derefter laver den en ny fil `albumrepositoryupdated.txt` som har det hentede id ved siden af linjen.
syntax er "[kunstner] - [album]", og den læser baseret på linje.

`fetchCoversFromFile.js` fetcher album covers i en `resources\covers` mappe baseret på `albumrepositoryupdated.txt`; husk at have kørt `searchDeezerIDs.js` først i dette tilfælde.

`fetchAlbumCovers.js` fetcher album covers i samme `resources\covers` mappe, men baseret på ID'er i en SQL fil. syntax'et i SQL filen skal være således:

her starter den med at hente id'er

```
INSERT INTO album(id)
VALUES (
```

sørg for at insert statementet kun inserter ID's -- resten af dataen for album burde blive lavet med et seperat insert statement så parsing koden i `fetchAlbumCovers.js` ikke bliver forvirret.

```
        401351),
       (510153221),
       (74479),
```

til sidst stopper filen med at læse når denne del af SQL filen er læst:

```
);
-- END OF ID's
```

i dette repo findes en `sampleSQL.sql` fil som `fetchAlbumCovers.js` tager fra.

også inkluderet er en `buildSQL.js` fil som baseret på `albumrepositoryupdated.txt` (igen, husk at kør `searchDeezerIDs.js`) laver insert statements for albums i en `buildSQL.sql` fil, imellem markers start (`---buildSQLstart`) og slut (`---buildSQLend`)

der er nu også en nu en `buildDatabase.js` fil, som skal bygge alt sample data baseret på en `data.json` (som bygges samtidigt med `albumrepositoryupdated.txt` af `searchDeezerIDs.js`) fil og evt. spytte det ud til `SQLinserts.sql`. Indtil videre bygges tilstrækkelige `album` og `album_artist` tabeller som arrays hvor hver linje er en entry. printes i konsollen. mangler at printe til sql filen, og så selvfølgelig også at bygge de andre nødvendige tabeller.
