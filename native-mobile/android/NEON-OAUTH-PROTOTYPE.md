# Android Neon Google sign-in prototype (not enabled in release)

The default and release app still use the existing Android account path. No
credential, PIN exemption, production account, provider setting, or signing key
is added by this branch.

This prototype initiates Neon in the same private owner WebView, opens only the
validated Neon authorization initializer in the system browser, and returns via
a verified HTTPS App Link for `/kamera/android-neon-return.html`. The app accepts
only an exact, recent, one-use in-memory state. The verifier returns to its
initiating document through AndroidX WebKit's origin- and main-frame-restricted
message listener. The panel redeems it in that same WebView, removes the verifier
from its address, then requires Neon account-ID mapping and the existing PIN.

The opt-in Gradle property `-PneonAndroidOAuthPrototype=true` applies only to
debug (package suffix `.preview`) and still requires Android 12+ with verified
domain association. Ordinary release builds still leave OAuth off. An owner-signed build may opt in with `-PneonAndroidOAuthRelease=true`. No release is published automatically; publishing requires the exact validated main commit.

Before enabling a signed candidate or publishing anything:

1. Verify the SHA-256 certificate of the exact signed test APK with
   `apksigner verify --print-certs`. An APK file checksum is not a signing
   fingerprint. Establish an authorized HTTPS test deployment and associate the
   matching signed package via that domain's `/.well-known/assetlinks.json`.
   Review the host allowlist and Neon trusted origin for any test domain first.
   Do not add a generic preview/debug signature to the production domain.
2. On a real Android 12+ device, check the domain is *verified* for the package;
   manually selectable domains do not pass the runtime gate. Test cancellation,
   timeout, replay, browser unavailable, process death, return to old Android
   behavior, and post-login PIN with a dedicated fixture account.
3. Prove Neon can retain and redeem its initiating challenge under Android
   WebView cookie policy without blanket third-party cookies. Do not waive
   cookie protection or bypass identity mapping if verification fails. Check the
   callback allowlist with the actual authorized provider.
4. Verify the same mapped owner profile and private archive. Test playback,
   fullscreen/back, and export/share independently; this prototype does not add
   a native download or share bridge.
