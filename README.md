# Margin Notes

Standalone production host for [Margin Notes](https://zc-example-blog.zudolab.dev). The [CMS](https://zc-example-blog-cms.zudolab.dev/signin) requires team membership. Comments and the newsletter form are demonstrations. They send no mail and retain no visitor input after reload.

The host pack, 8 English Markdown essays, 10 WebP illustrations, catalog, styles and component tests originate from [demo-blog at c171ae9](https://github.com/Takazudo/zudo-composer/tree/c171ae96b60e0f379b7e7994b073509edd1a2c9a/packages/demo-blog). See LICENSE and images-src/manifest.json. The static demo remains independent. Do not put future editorial content, real accounts or credentials in this repository.

## Local verification

Use Node 26.15.0 and pnpm 12.30.1. With actionlint 1.7.9 and Chromium available, run the following in order.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
pnpm test:local
pnpm test:browser
pnpm cf:check
pnpm actionlint
```

Install the Chromium build for Playwright with `pnpm exec playwright install chromium` if a system Chromium is unavailable. All browser requests in the suite use local fixtures. The [host contract](docs/host-contract.md) describes what each step exercises. Read the [operations guide](docs/operations.md) before approving a release.
