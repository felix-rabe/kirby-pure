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
// your-project/index.php
pureCss('your-project', 'css/your-project.css');
pureJs('your-project', 'js/your-project.js');
```

For navigation-compatible scripts, use `seamlessNavigation: true`. See [Seamless Navigation](#seamless-navigation) below.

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

Enable `Prefetch Pages` in the `Site Settings` to preload linked published pages on hover or touch independently of Seamless Navigation. The HTML will be stored in the private browser cache for 60 seconds. 

Exclude dynamic or sensitive pages and templates if needed:

```php
// site/config/config.php
'kirbypure.core.prefetch.exclude.pages' => ['contact', 'account'],
'kirbypure.core.prefetch.exclude.templates' => ['shop'],
```

### Seamless Navigation

Enable `Seamless Navigation` in the `Site Settings` (off by default, independent of Prefetch Pages). Choose `None`, `Fade`, `Crossfade`, `Follow On-Scroll` or `Custom`. Use the Pure document structure with a `main` element.

#### Project Integration

When using Seamless Navigation, add `seamlessNavigation: true` to the asset registration of all navigation-compatible scripts, including vendor dependencies. The same rule applies to all plugins:

```php
// your-project/index.php
pureJs('your-project', 'js/your-project.js', seamlessNavigation: true);
```

If either the current or the target page contains unmanaged scripts, Seamless Navigation falls back to a full page reload.

For components that need to be initialized and cleaned up on page changes, define your own `init` and `destroy` functions and register them with a unique name:

```js
// your-project/assets/js/your-project.js
Pure.register('your-component', { init, destroy });
```

Registration also works with Seamless Navigation disabled.

#### Page Contexts

Components that support multiple independent page instances can use
`Pure.registerPage()` instead of `Pure.register()`.

```js
Pure.registerPage('your-component', () => {
  let elements = [];

  return {
    init(page) {
      elements = page.queryAll('.your-component');
      // Initialize this page instance.
    },
    destroy(page) {
      // Remove listeners and destroy component instances.
      elements = [];
    }
  };
});
```

Each factory creates an independent module instance.
The page context provides `root`, `url`, `query()` and `queryAll()`.

Use page-scoped queries and instance-local state for components
that participate in prepared page transitions.
Existing `Pure.register()` modules remain supported.

#### Custom Transitions

Select `Custom` and define your own transition in a managed project script:

```js
// your-project/assets/js/your-project.js
Pure.setTransition(async ({ swap, duration }) => {
  await animateOut(duration / 2);
  await swap();
  await animateIn(duration / 2);
});
```

Provide your own animation functions. Without a registered handler, `Custom` behaves like `None`.

#### Prepared Pages

Custom transitions can optionally use `preparePage()` to load
and initialize the destination page before swapping.

```js
Pure.setTransition(async ({ preparePage, swap }) => {
  const { page, layer, main } = await preparePage();

  // Implement your custom transition using the prepared page.

  await swap();
});
```

The prepared page is initially hidden and non-interactive.
Page-scoped module instances can be retained when the destination
becomes the active page.

The events `pure:beforePreparePageModules` and
`pure:afterPreparePageModules` allow project-specific preparation.

Prepared pages are experimental. Projects must account for shared
styles, global state and persistent interface elements.

#### Browser History

With `Custom` selected, Pure does not enforce a built-in fade
during navigation or browser Back / Forward.
Project-specific transitions and on-scroll effects remain independent.

#### HTML Attributes

| Attribute | Purpose |
| --- | --- |
| `data-pure-seamless-navigation-managed` | Mark navigation-compatible scripts. |
| `data-pure-no-seamless-navigation` | Exclude links or containers from Seamless Navigation. |
| `data-pure-transition-persist` | Exclude elements from built-in animations, not DOM replacement. |

The standard site header is automatically excluded from built-in animations.

#### JavaScript API

- `Pure.navigate(url, options)` — navigate programmatically, respecting project exclusions.
- `Pure.setTransition(null)` — remove a custom transition.
- Events on `document`: `pure:beforeNavigate`, `pure:beforeSwap` (cancelable), `pure:afterSwap`, `pure:afterNavigate`.

Prefetch exclusions also apply to Seamless Navigation. Unsupported navigation falls back to a full reload. Crossfade falls back to Fade; reduced motion disables animations. Seamless Navigation is experimental; test before deployment.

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
