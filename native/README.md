# Installable apps

Both open https://sm-voter.up.railway.app, so site changes reach them without a rebuild.
Built files are committed in `public/downloads/`.

- Windows: `cd native/windows && makensis installer.nsi`
- Android: `cd native/android && KEYSTORE_FILE=... KEYSTORE_PASSWORD=... gradle assembleRelease`
  (JDK 17, Gradle 8.9, Android SDK 35), then copy the APK to `public/downloads/sm-voter.apk`.
  Raise `versionCode` for each update and sign with the same keystore. Its fingerprint is in
  `server.ts` (`/.well-known/assetlinks.json`).

If the domain changes, update it in `strings.xml`, `AndroidManifest.xml` and `installer.nsi`.
