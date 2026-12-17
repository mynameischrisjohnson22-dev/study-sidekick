# Study Sidekick Windows updates

Version 1.2.0 is the first updater-capable version. The app checks the latest public GitHub release on startup and every six hours. Users can also use Settings → Check for updates. No notes or credentials are sent to GitHub. These requests disclose normal network information such as IP address. A verified update installs on normal exit or when the user chooses Restart now. Restart closes the current session, including screen sharing, unsaved notes and answers. The user data folder stays in place. To recover from a failed upgrade, close Sidekick and use the official installer manually in the existing folder.

## Publish subsequent versions
1. Use a fresh checkout of main. Keep app/update-public.pem unchanged. In app run npm version patch --no-git-tag-version to bump both package files. Commit and push the changes. Keep the exact source checkout for signing.
2. Test the resulting Windows build. Check the workflow hash against the installer. Use the verified installer if using SignPath. Update signing must be the final step. Never mix artifacts between builds.
3. On the publisher PC, from the root of the matching checkout run the following command, substituting the actual version and path.

    node tools/release.cjs sign 1.2.1 "C:\Downloads\Study-Sidekick-Setup.exe"

4. Create a stable GitHub release tagged v1.2.1 for that commit. Upload Study-Sidekick-Setup.exe and sidekick-update.json together before publishing as Latest. Never reuse a version number or sign an untrusted installer. Open a 1.2.0 installation and use Check for updates, then Restart now. Verify the version in Settings. Test ordinary quit separately.
5. The signature is Ed25519 over product, stable version, byte count and SHA-256 separated by LF. Key generation is local. Back up the private PEM separately and securely. A replacement key requires a deliberate migration. Do not commit the private key. Update signatures do not replace Authenticode signing.

Only stable numeric x.y.z releases with matching v-prefixed tags and exact asset names are supported. The app skips equal and older versions. To roll back a regression, ship a higher version containing the fix. A missing or invalid feed leaves the installed version in use. Releasing source, a Railway deployment or a successful workflow alone does not deliver an update.
