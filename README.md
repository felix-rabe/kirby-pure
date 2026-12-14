# Kirby Pure

![Kirby Pure](assets/icons/pure-hero-03.png)

> **Experimental Early Alpha Release**

## About

Kirby Pure is a plugin that establishes an infrastructure for keeping reusable components and entire projects **within the plugin layer** while keeping Kirby's Plainkit clean. It is intended to be used with [Kirby Pure Blocks](https://github.com/felix-rabe/kirby-pure-blocks).

### Intended Strategy

```text
site/
└── plugins/
    ├── kirby-pure/
    ├── kirby-pure-blocks/
    └── your-project/
```
- `Kirby CMS Plainkit` provides the foundation and content organization.
- `Kirby Pure` provides header and footer snippets to utilize site and SEO settings as well as reusable variables.
- `Kirby Pure Blocks` provides image and video rendering markups as well as a set of blocks.
- `Your Project` provides your fonts, custom blocks, layout and all other project-specific functionality.

### Recommended AI Workflow

Feed `kirby-pure.zip` and `kirby-pure-blocks.zip` to your AI agent and instruct it to build your project as a dedicated plugin and return it as `your-project.zip`. Then start iterating.

## Requirements

- Kirby 6

## Installation

### Composer

Run the following command from your Kirby project root:

```bash
composer require felix-rabe/kirby-pure
```

### Manual

Copy this repository to:

```text
site/plugins/kirby-pure
```

## Integration

Kirby Pure automatically loads its core CSS and JavaScript assets.

### Site Blueprint

Pure provides reusable site blueprint tabs for your `site.yml`:

```yaml
tabs:
  siteSettings:
    extends: tabs/pure-site-settings

  seo:
    extends: tabs/pure-seo
```

### Header and Footer

Add the Pure header and footer snippets to your project template to use the site and SEO settings:

```php
<?php
snippet('pure-header');
snippet('pure-footer');
?>
```

`pure-header` should be rendered at the beginning of the page template and `pure-footer` at the end. Together, they provide the HTML document structure, including `head`, `body`, and `footer`.

## Core Assets

### Font

Kirby Pure includes `TeX Gyre Heros` as its open source default font. Four styles `Regular`, `Italic`, `Bold`, `Bold Italic` are available. The webfont files are part of the plugin and are loaded through `pure-fonts.css`.

### Project Assets

Pure provides `pureCss()` and `pureJs()` helpers for loading project-plugin assets with content-based cache busting. Versions are calculated from the original asset files while retaining Kirby’s regular media URLs.

```php
// In your project plugin’s index.php
pureCss('your-project', 'css/your-project.css');
pureJs('your-project', 'js/your-project.js');
```

### On-Scroll Transitions

Kirby Pure includes an optional on-scroll transition system that can be configured in the Panel site settings. Available effects are `None`, `Stagger`, `Fade In`, and `Fade In + Slide Up`. Elements can participate in the transition system using the global helper:

```html
<div <?= pureOnScrollAttribute() ?>>
```

When using such a renderer inside an element that already handles the transition, its own transition can be disabled to avoid applying the transition twice:

```php
snippet('render/pure-image', [
    'image' => $image,
    'onScrollTransition' => false,
]);
```
```html
<div <?= pureOnScrollAttribute($onScrollTransition) ?>>
```

### Prefetch Pages

Enable `Prefetch Pages` in the `Site Settings` to preload linked published pages on hover or touch independently of Ajax Navigation. The HTML will be stored in the private browser cache for 60 seconds. 

Exclude dynamic or sensitive pages and templates in `site/config/config.php` if needed:

```php
'kirbypure.core.prefetch.exclude.pages' => ['contact', 'account'],
'kirbypure.core.prefetch.exclude.templates' => ['shop'],
```

### Ajax Navigation

Enable `Ajax Navigation` in `Site Settings → Navigation & Transitions` (off by default, independent of Prefetch). Choose None, Fade, Crossfade (Fade fallback) or Custom, and set the total duration (default: 300 ms). Reduced motion disables animation.

#### Project Integration

Pure replaces the body and handles assets, metadata and history. Use the Pure document structure with a `main` element. Custom scripts must support repeated initialization and cleanup; `DOMContentLoaded` alone is not sufficient.

Mark compatible same-origin scripts as managed:

```php
<?= str_replace('<script ', '<script data-pure-ajax-managed ',
    pureJs('your-project', 'js/your-project.js')) ?>
```

Register custom modules with a unique name:

```js
const module = { init, destroy };
(window.__pureModules ||= new Map()).set('project:block', module);
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
```

`init()` must be idempotent, query the current DOM and handle absent or multiple blocks. `destroy()` must clean up listeners, observers, timers and instances. Scope custom CSS to the page or block.

#### Custom Navigation

Register an async transition in a managed project script:

```js
Pure.setTransition(async ({ swap, duration }) => {
  await animateOut(duration / 2);
  await swap();
  await animateIn(duration / 2);
});
```

Animation functions are project-defined. Await `swap()` to replace the DOM; Pure ensures a single swap. Without a handler, or with reduced motion, Custom behaves like None. `Pure.setTransition(null)` clears the handler.

- `Pure.navigate(url, { transition: 'none', duration: 300 })` — use native navigation if unavailable.
- Events on `document`: `pure:beforeNavigate`, `pure:beforeSwap` (cancelable), `pure:afterSwap`, `pure:afterNavigate`. Detail: `url`, `options`, parsed destination `document` when available. Events are synchronous.
- `data-pure-transition-persist` — exclude matching elements on both pages from animation (not DOM replacement). The standard header is excluded automatically.
- `data-pure-no-ajax` — opt out of intercepted link navigation on a link or ancestor.

Prefetch exclusions also apply to Ajax. Forms, unmanaged scripts, unsupported documents, redirects and errors fall back to native navigation. Current-page clicks are ignored; anchors, query links and downloads retain native behavior. Custom navigation calls must respect project exclusions.

Test custom blocks, transitions, history and repeated navigation in Safari, Chrome and Firefox before deployment. Ajax is experimental in 0.3.0.

## SEO and Indexing

Kirby Pure provides the basic infrastructure for search-engine indexing and machine-readable site information.

### Global SEO

Global SEO settings are configured through the Pure SEO site tab described above.

### Page SEO

Kirby Pure provides a reusable SEO section for individual page blueprints that can override the global SEO settings:

```yaml
tabs:
  seo:
    label: SEO
    icon: search
    columns:
      main:
        width: 1/2
        sections:
          seo:
            extends: sections/pure-page-seo
```

### Sitemap, robots.txt, llms.txt & Schema.org

Pure automatically provides site-level `sitemap.xml`, `robots.txt`, `llms.txt`, and `Schema.org` structured data.

The sitemap includes indexable pages only. `robots.txt` follows the site's indexing settings, while `llms.txt` provides basic information about the website. Schema.org metadata is generated automatically from the site's content and settings.

Custom `robots.txt`, `llms.txt` and `Schema.org` content can optionally be provided through the site's SEO settings.

### Canonical URLs and Domain Redirects

Pure generates canonical URLs and Open Graph URLs from each page URL. To avoid duplicate domain variants, configure a permanent server-side redirect from `www` to non-`www` (or vice versa), according to your preferred domain.

For Apache, add the following immediately after `RewriteEngine On` in the site's `.htaccess`, before Kirby's rewrite rules:

```apache
# Redirect www to non-www (replace example.com with your domain)
RewriteCond %{HTTP_HOST} ^www\.example\.com$ [NC]
RewriteRule ^ https://example.com%{REQUEST_URI} [R=301,L]
```

Use the opposite direction if `www` is your preferred domain. Ensure the preferred domain is also used for the site's configured URL, sitemap, and internal links. This redirect is handled by the web server, not by Pure.

Verify the response with `curl -I https://www.example.com/`: it should return `301` and a `Location` header pointing to the preferred domain. Check that subpages redirect to their corresponding paths as well.

## Recommended Plugins

Pure works without these plugins, but the following additions are recommended for a typical setup:

- [Kirby Pure Blocks](https://github.com/felix-rabe/kirby-pure-blocks) – Flexible blocks and layout tools designed to work with Pure.

- [Kirby Pure Stats](https://github.com/felix-rabe/kirby-pure-stats) – Simple, privacy-friendly page-view statistics.

- [Kirby Backups](https://github.com/sylvainjule/kirby-backups) – Create and manage content backups from the Panel.

- [Visual Block Selector](https://github.com/junohamburg/kirby-visual-block-selector) – Visual block selection in the Panel.

- [Kirby Trash](https://github.com/sigtrygg-space/kirby-trash) – Adds a trash workflow for deleted pages.

- [Video Thumbnail](https://github.com/yolu-ch/kirby-video-thumbnail) – Generate thumbnails for uploaded videos.

## Deployment

### File Permissions

When deploying a Kirby project as a ZIP archive, ensure correct Unix file permissions to prevent `403 Forbidden` errors on shared hosting environments. Within the deployment copy, directories should generally use `755` and regular files `644`. Run the following commands from the Kirby project root, adjusting the plugin paths to match your project structure:

```bash
cd site/plugins

find kirby-pure kirby-pure-blocks your-project \
  -name .git -prune -o -type d -exec chmod 755 {} +

find kirby-pure kirby-pure-blocks your-project \
  -name .git -prune -o -type f \
  ! -perm -100 ! -perm -010 ! -perm -001 -exec chmod 644 {} +
```

### Media Folder

Exclude the locally generated `media/` folder from the deployment ZIP. Kirby will regenerate it, including plugin assets, on the server with the appropriate permissions.

## License

MIT © 2026 Felix Rabe
