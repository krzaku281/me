const CERTIFICATE_ERROR_CODES = new Set([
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
]);

export function isCertificateError(error) {
	const pending = [error];
	const visited = new Set();

	while (pending.length) {
		const current = pending.pop();
		if (!current || typeof current !== 'object' || visited.has(current)) continue;
		visited.add(current);

		if (typeof current.code === 'string' && CERTIFICATE_ERROR_CODES.has(current.code)) return true;
		if (current.cause) pending.push(current.cause);
		if (Array.isArray(current.errors)) pending.push(...current.errors);
	}

	return false;
}
