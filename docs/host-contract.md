# Hosted Composer integration contract

Use a unique project, workspace, CMS origin, visitor origin and binding set per host. This implementation uses `zc-example-blog`, `zc-example-blog-hosted`, `https://zc-example-blog-cms.zudolab.dev` and `https://zc-example-blog.zudolab.dev`. The pack remains the self-export `demo-blog/components`. The installed public entries, peer set and lockfile are part of the contract. Re-run both integration suites for every pin change.

## Build and first import

1. Run `pnpm install --frozen-lockfile`, `pnpm check` and `pnpm build` with the declared versions. Edit structure in site-project.ts and regenerate with `pnpm exec zudo-composer generate`. Preserve original records. The pack manifest and client are compiled at build time. The static comparison site supplies CSS and test expectations only.
2. Review the complete seed-manifest.json against the source and byte checksums, including Markdown and sharing images. The operator invokes the separately bundled `dist/initialize.mjs` export `initialize(env, approvedSha256, readImageByName)` with dedicated bindings in a private maintenance context and the independently approved digest. It is absent from all deployed entrypoints. The integration driver in tests/runtime.mjs provides a local example.
3. Start only with three empty databases and an empty bucket. Verify the bytes, store content-addressed objects and version manifest, initialize Hosted Content, seed authoring from its baseline with an installation marker for this workspace, and apply Teams migrations. No request or deployment creates a missing store. Fail closed on partial initialization. Keep the stores for recovery and reconcile the last successful step before retrying. Never clear the working workspace to repair initialization.

## Request boundary

| Surface | Contract |
| --- | --- |
| Public | GET or HEAD on a projected route or approved image, plus the client and stylesheet. Unknown routes return 404. |
| Private binding | Visitor calls only the named Published entrypoint of the CMS. Read the head each time. Cache a projection per immutable head, with no shared HTTP cache. Resolve images against the active manifest and verify byte digests. |
| Console | Sign in by code via internal MAIL, fixed bootstrap-only project. Remove BOOTSTRAP_EMAIL after enrollment. Team and audit pages require an active administrator. |
| Editor | Run Worker first. Require an active project member for HTML, bundles, preview and all providers. Check the origin on writes. Exclude the raw domain commit API. The code owns structure. |
| Authoring | Use the same workspace in the editor build and providers. Mount at `/projects/zc-example-blog/api/authoring`. Content, Assets, Mapping and Sitemap use provider operations. Preserve record tokens, operation keys and history. Preview uses createHostedSitePages and the real pack. |
| Publish | Members review the complete plan. Administrators apply its exact digest. A plan includes changed fields, lifecycle, target version, definition, capture digest and build SHA. Recheck workspace heads and membership before the Content conditional commit. After 409, refresh and review a new plan. On a lost acknowledgement retry the same digest for the receipt. |

## Publication and recovery

The workspace returns models sorted by ID. Reorder them by declared model ID before exact schema comparison. Never substitute models or discard missing fields. A new draft becomes published through reviewed apply. An existing entry explicitly withdrawn stays offline. The Content head names a separate immutable image manifest by digest. Media written before an aborted commit have no public authority. The published reader filters by lifecycle, and projectHostedSite compiles the routes from that snapshot. The visitor renders the route through the host document and mounts only its public component tree.

D1 databases do not share a transaction. The last workspace and role checks precede the conditional Content write. A subsequent workspace edit remains a separate draft. If the post-commit workspace reconciliation fails, stop further publishing, inspect the receipt and the new entries' lifecycles, and reconcile before another plan. Restore through a new reviewed revision. Retain history, all referenced R2 versions, and the previous compatible code artifact.

## Repeatable local proof

Run `pnpm test:local` for workerd, three persisted D1 stores, private R2 and synthetic mail, then `pnpm test:browser` for Chromium with isolated test origins. Compare paired screenshots and measurements under test-results/browser. Run `pnpm cf:check` to dry-run each prebuilt Worker. The local database UUIDs stand in for production IDs and are ineligible for deployment.

### Independent reference

CI checks out the original public demo at the pinned source commit c171ae96b60e0f379b7e7994b073509edd1a2c9a in a separate folder. It builds only packages/demo-blog with the locked standalone dependencies. Keep the full pack, styles, tests and original records together in the reference folder. The stylesheet compiler discovers utility classes across these files. For example, omitting the tests from a source copy can omit the section padding utility and change article positions.

For an already built reference, set BLOG_REFERENCE_DIST to the reference dist-site directory when running pnpm test:browser. Without this variable the suite uses the host's local static build. In both cases the visitor side goes through the two real Worker entrypoints. The suite records paired full-page captures and computed measurements for the seed paths at 390 × 844 and 1440 × 900. It checks the editor with separate synthetic databases at each width. Review the language of the controls in addition to the locale of the browser. The team console and the hosted editor choose Japanese for a lowercase ja prefix. The team console reads Accept-Language and the editor reads navigator.language. Site content stays in English.

The Composer pin is the Git package output `c3cbf3f0ae0d09044df189dea6bb4b2850509e56` identified by the [upstream receipt](https://github.com/Takazudo/zudo-composer/blob/d76da72308d9f46046f4f20eaef0748971b67404/verification/hosted-content/current-payload.json). The upstream payload check covers 828 packed files with SHA-256 `573067b8f230dbc73d05abe29fa6d0d73fb5e342bfb0ebd0f573cffeee6194ae`.

The editor suite covers both locales at each width. It delays one editor chunk to observe the opening message, fails that request once, and checks the localized error and keyboard retry before editing. It verifies the labels for draft save, publication review and confirmation, concurrent edits, history comparison and restore. Each test applies one reviewed digest to an isolated local store and checks the visitor title before and after approval. A second browser saves a conflicting edit and restores the earlier revision as a new draft. Review the expected and actual text, revision labels and digests in test-results/editor/*-controls.json alongside the screenshots. These checks cover the named actions. Other surfaces such as Add entry, All assets and Page composition still use English.
