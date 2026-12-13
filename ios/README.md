# OGTV for iPhone

Two apps from one code, like the Android ones. Both open the live site (ogtv.co.in), so most changes reach them without a new app.

| App | For | Out of sight or locked |
|---|---|---|
| **OGTV** | The App Store, TestFlight, anyone | Pauses, and rejoins its channel live on return |
| **OGTV Home** | Your own iPhones only. Never share it or send it to a store | Plays on as sound while its sound is on |

OGTV Home changes YouTube's player to do this, which YouTube's policies don't allow. The other app has none of that code in it.

## Getting the app files

GitHub builds both on every push to the `ios-app` branch: **Actions → iPhone apps → the newest run → Artifacts → apps**. They need iOS 16 or later, on an iPhone.

The files carry no signature. Apple installs only signed apps, so each is signed as it is installed, in one of two ways.

### With a free Apple ID (your own iPhone)

1. On the laptop install [Sideloadly](https://sideloadly.io) and Apple's iTunes and iCloud, from Apple's site rather than the Microsoft Store.
2. Connect the iPhone by cable and tap **Trust**.
3. Drag the `.ipa` file into Sideloadly, enter the Apple ID, and press **Start**.
4. On the iPhone: **Settings → General → VPN & Device Management**, and trust your Apple ID.
5. On the iPhone: **Settings → Privacy & Security → Developer Mode**, turn it on and restart.

Apple ends a free signature after 7 days: run Sideloadly again (it can do this by itself over Wi-Fi). At most three such apps can be on an iPhone at once.

### With a paid developer account ($99 a year: App Store, TestFlight)

On a Mac with Xcode: `brew install xcodegen`, then in this folder `xcodegen`, then

    xcodebuild -project OGTV.xcodeproj -scheme OGTV -archivePath build/OGTV archive OGTV_TEAM=<team id> -allowProvisioningUpdates

and upload the archive from Xcode's Organizer. Only **OGTV** goes to Apple, never OGTV Home. Raise `CURRENT_PROJECT_VERSION` in `project.yml` for each upload.

## The code

- `Sources/RootViewController.swift`: the page, loading and no internet, in and out of sight, turning
- `Sources/Phone.swift`: haptics, volume, sharing, the icon's shortcuts
- `Sources/IntroView.swift`, `OfflineView.swift`: the opening and the no-signal TV, with the Android app's own clips and pictures
- `Sources/Scripts.swift`: the scripts added to the page, and OGTV Home's for YouTube's frame
- `Sources/Probe.swift`, `UITests/`: the tests (debug builds only)
