# Mobile release

The game is sold as a one-time $0.99 USD purchase. It contains no ads, analytics, or in-app purchases, and gameplay works offline.

## Build

    npm ci
    npm test
    npm run sync:mobile

## TestFlight

1. On macOS with Xcode 26 or later, open ios/App/App.xcodeproj.
2. Select the App target and choose the Level 29 Entertainment team under Signing & Capabilities. Confirm the bundle identifier com.level29ent.dojothreehands.
3. Create the app record in App Store Connect if it does not exist.
4. Archive for a generic iOS device and upload to App Store Connect, then add the processed build to TestFlight.

## Google Play

1. Create and securely back up a dedicated upload keystore outside this repository.
2. Set the four DOJO_ANDROID_* environment variables listed in the README.
3. Run cd android && ./gradlew bundleRelease.
4. Upload android/app/build/outputs/bundle/release/app-release.aab to Google Play internal testing with Play App Signing.

## Store listings

Set both stores to a paid app priced at $0.99 USD. Publish public/privacy.html at a public HTTPS URL and use it as the privacy policy URL. Complete age ratings, privacy disclosures, and screenshots, and test on physical iOS and Android devices.
