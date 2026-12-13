import type { Handle } from '@sveltejs/kit/hooks';

import { getRequestEvent } from '$app/server';
import { DEFAULT_LOCALE, LOCALES, textDirection, toLocale } from '@me/lib/i18n/config.ts';
import { locales, overwriteGetLocale } from '@me/lib/paraglide/runtime.js';
import { withCsp } from '@me/lib/server/csp.ts';

if (locales.join() !== LOCALES.join()) {
	throw new Error(
		`Locales in project.inlang/settings.json (${locales}) and src/lib/i18n/config.ts (${LOCALES}) differ`
	);
}

// During SSR/prerender the language is the [lang] segment of the current request.
overwriteGetLocale(() => {
	try {
		return toLocale(getRequestEvent().params.lang);
	} catch {
		return DEFAULT_LOCALE;
	}
});

export const handle: Handle = ({ event, resolve }) => {
	const locale = toLocale(event.params.lang);
	return resolve(event, {
		// Prerendered pages are not streamed: the chunk is the whole document,
		// so withCsp sees every inline script.
		transformPageChunk: ({ html }) =>
			withCsp(html.replace('%lang%', locale).replace('%dir%', textDirection(locale)))
	});
};
