---
layout: page
title: Crowdin with Jackal
---

Use the theme switcher in the header, then open the language picker in the
lower left. The picker follows the site's palette and custom colors in both
light and dark modes. This page uses Jackal's forest palette.

## Choose a translation project

For the LizardByte website, add this call to `assets/js/crowdin-init.js`.

```javascript
globalThis.initCrowdIn('LizardByte', 'jekyll');
```

This sample runs on the documentation site, so its initializer uses
`'LizardByte-docs'` as the first argument. Both use `'jekyll'` for the native
floating picker. Jackal supplies the styles.

## Load shared-web

List the shared-web script before the initializer in `_config.yml`. Choose
one of the following sources.

### jsDelivr

```yaml
jackal:
  scripts:
    - https://cdn.jsdelivr.net/npm/@lizardbyte/shared-web@latest/dist/crowdin.js
    - /assets/js/crowdin-init.js
```

Replace `latest` with a published package version for immutable URLs.

### npm

Install the package as a build dependency.

```bash
npm install --save-dev @lizardbyte/shared-web --ignore-scripts
```

Copy `node_modules/@lizardbyte/shared-web/dist/crowdin.js` into
`assets/shared-web/` in the built site, as this sample's `build.js` does.

```yaml
jackal:
  scripts:
    - /assets/shared-web/crowdin.js
    - /assets/js/crowdin-init.js
```
