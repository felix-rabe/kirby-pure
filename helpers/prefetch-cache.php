<?php

/** Published pages are eligible unless explicitly excluded by the project. */
function purePrefetchEligible(\Kirby\Cms\Page $page): bool
{
    if ($page->isDraft() || $page->id() === 'error' || $page->isErrorPage()) {
        return false;
    }

    return !in_array($page->id(), (array) option('kirbypure.core.prefetch.exclude.pages', []), true)
        && !in_array($page->intendedTemplate()->name(), (array) option('kirbypure.core.prefetch.exclude.templates', []), true);
}

function purePrefetchCacheHeader(string $contentType, array $data, string $html): void
{
    if (!site()->prefetchPages()->toBool()
        || !in_array($contentType, ['html', 'text/html'], true)
        || ($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET'
        || ($_SERVER['HTTP_X_PURE_PREFETCH'] ?? '') !== '1'
        || !empty($_SERVER['QUERY_STRING'])
        || !empty($_SERVER['HTTP_COOKIE'])
        || !empty($_SERVER['HTTP_AUTHORIZATION'])
        || !empty($_SERVER['PHP_AUTH_USER'])
        || headers_sent()
        || (http_response_code() !== false && http_response_code() !== 200)
        || preg_match('~<form\b~i', $html)
    ) {
        return;
    }

    $page = $data['page'] ?? null;
    if (!$page instanceof \Kirby\Cms\Page || !purePrefetchEligible($page)) {
        return;
    }

    foreach (headers_list() as $header) {
        if (preg_match('~^(cache-control|expires|pragma|set-cookie|location):~i', $header)) {
            return;
        }
    }

    header('Cache-Control: private, max-age=60');
}
