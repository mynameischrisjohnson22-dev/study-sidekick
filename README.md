# Study Sidekick Windows signing

Commit this folder's contents including .github to the repository root. Keep private unless you decide to release the source. Review dependencies and licensing before public distribution.

1. Run Actions → Sidekick Windows → Run workflow on the default branch with signing unchecked. Verify the Windows build succeeds.
2. Connect the repository to SignPath's GitHub Actions integration. Configure a project and policy with an authorized submitter and approver. Configure the GitHub artifact as a ZIP containing Study-Sidekick-Setup.exe at its root, with Authenticode signing and timestamping for that executable.
3. In GitHub Settings → Environments create signpath, restrict deployment to the protected default branch and configure reviewers where available. Store the submitter token as environment secret SIGNPATH_API_TOKEN. Set environment variables SIGNPATH_ORGANIZATION_ID, SIGNPATH_PROJECT_SLUG, SIGNPATH_POLICY_SLUG and SIGNPATH_ARTIFACT_SLUG using values from SignPath.
4. Run again on the default branch with signing checked. Approve the request in SignPath after reviewing the commit and build. Download verified-installer and check the displayed publisher against your intended certificate. Only distribute the verified EXE. The local release command rebuilds an unsigned copy.

This first workflow signs only the outer setup. The embedded NSIS installer, uninstaller and installed app need separate signing before packaging for full coverage. No automatic publishing.

https://signpath.org/terms
https://github.com/SignPath/github-action-submit-signing-request
