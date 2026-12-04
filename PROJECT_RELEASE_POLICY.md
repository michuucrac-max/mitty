# Molly release announcement policy

Every version update must automatically produce two announcements from the same release record:

1. **Public announcement:** every visitor sees the version announcement once through the shared release popup.
2. **Staff announcement:** authenticated moderators and developers see a separate staff-only popup in Social once per version.

The package version is the source of truth. Add one entry to `release-notes.json` using that exact version. The public popup reads `title` and `description`. The staff popup automatically reads `staffTitle` and `staffDescription`; when those fields are absent, it reuses the public title and description. No developer needs to manually publish a second staff announcement.

Keep the staff endpoint restricted to verified community moderators/developers. Do not add a persistent bottom navigation bar or floating bottom announcement launcher; use the existing page navigation and the in-page/footer news link instead.
