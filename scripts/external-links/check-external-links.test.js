import assert from 'node:assert/strict';
import test from 'node:test';

import { isCertificateError } from './external-link-errors.js';

test('recognizes a hostname mismatch in a nested fetch error', () => {
	const cause = Object.assign(new Error('Hostname does not match certificate altnames'), {
		code: 'ERR_TLS_CERT_ALTNAME_INVALID'
	});

	assert.equal(isCertificateError(new TypeError('fetch failed', { cause })), true);
});

test('recognizes certificate errors nested in an AggregateError', () => {
	const cause = Object.assign(new Error('certificate has expired'), {
		code: 'CERT_HAS_EXPIRED'
	});

	assert.equal(isCertificateError(new AggregateError([cause], 'fetch failed')), true);
});

test('does not downgrade DNS, timeout, or generic connection errors to warnings', () => {
	for (const code of ['ENOTFOUND', 'ETIMEDOUT', 'ECONNREFUSED']) {
		assert.equal(isCertificateError(Object.assign(new Error('fetch failed'), { code })), false);
	}
});
