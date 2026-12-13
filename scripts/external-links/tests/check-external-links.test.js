import { describe, expect, it } from 'vitest';

import { isCertificateError } from '../external-link-errors.js';

describe('isCertificateError', () => {
	it.each([
		'ERR_TLS_CERT_ALTNAME_INVALID',
		'CERT_HAS_EXPIRED',
		'CERT_NOT_YET_VALID',
		'CERT_REVOKED',
		'CERT_UNTRUSTED',
		'DEPTH_ZERO_SELF_SIGNED_CERT',
		'SELF_SIGNED_CERT_IN_CHAIN',
		'UNABLE_TO_GET_ISSUER_CERT',
		'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
		'UNABLE_TO_VERIFY_LEAF_SIGNATURE'
	])('recognizes %s', (code) => {
		expect(isCertificateError(Object.assign(new Error('certificate error'), { code }))).toBe(true);
	});

	it('recognizes certificate errors nested in a fetch cause', () => {
		const cause = Object.assign(new Error('certificate mismatch'), {
			code: 'ERR_TLS_CERT_ALTNAME_INVALID'
		});

		expect(isCertificateError(new TypeError('fetch failed', { cause }))).toBe(true);
	});

	it('recognizes errors nested in AggregateError', () => {
		const cause = Object.assign(new Error('certificate has expired'), {
			code: 'CERT_HAS_EXPIRED'
		});

		expect(isCertificateError(new AggregateError([cause], 'fetch failed'))).toBe(true);
	});

	it('does not downgrade DNS, timeout, or generic connection errors to warnings', () => {
		for (const code of ['ENOTFOUND', 'ETIMEDOUT', 'ECONNREFUSED']) {
			expect(isCertificateError(Object.assign(new Error('fetch failed'), { code }))).toBe(false);
		}
	});

	it('handles non-errors and cyclic causes safely', () => {
		const circular = new Error('circular');
		circular.cause = circular;

		expect(isCertificateError(null)).toBe(false);
		expect(isCertificateError('CERT_HAS_EXPIRED')).toBe(false);
		expect(isCertificateError(circular)).toBe(false);
	});
});
