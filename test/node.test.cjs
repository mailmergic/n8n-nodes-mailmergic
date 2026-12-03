// Tests against the built node (run `npm run build` first; `npm test`).
// The node runs with a fake n8n context and a fake MailMergic API; nothing
// is sent anywhere.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MailMergic } = require('../dist/nodes/MailMergic/MailMergic.node.js');
const { MailMergicApi } = require('../dist/credentials/MailMergicApi.credentials.js');
const {
	placeholderColumns,
	buildPlaceholders,
} = require('../dist/nodes/MailMergic/shared/columns.js');
const methods = require('../dist/nodes/MailMergic/methods.js');

const PDF_PLACEHOLDERS = [
	{ type: 'text', text: '{{First}} {{Last}}' },
	{ type: 'text', text: 'Grade: {{Grade}}' },
	{ type: 'text', text: 'Course' }, // legacy data field
	{ type: 'static', text: 'Certificate of completion' }, // plain text box
	{ type: 'rectangle', text: '' },
	{ type: 'image', staticImageId: 'img1', text: 'logo' },
	{ type: 'text', text: '{{First}}' }, // repeated column
];

const MERGE = {
	mergeId: 'mrg_1',
	templateId: 'tmpl_abc',
	file: {
		filename: 'Ada Lovelace.pdf',
		url: 'https://storage.example/f.pdf',
		mimeType: 'application/pdf',
	},
};

/** A fake IExecuteFunctions / ILoadOptionsFunctions. */
function fakeContext({
	params = {},
	items = [{ json: {} }],
	routes = {},
	continueOnFail = false,
} = {}) {
	const calls = [];
	const respond = (opts, authed) => {
		calls.push({ ...opts, authed });
		const key = `${opts.method} ${opts.url}`;
		if (!(key in routes)) throw new Error(`no route ${key}`);
		const r = routes[key];
		return typeof r === 'function' ? r(opts) : r;
	};
	return {
		calls,
		getInputData: () => items,
		getNode: () => ({
			name: 'MailMergic',
			type: 'n8n-nodes-mailmergic.mailMergic',
			typeVersion: 1,
			parameters: {},
		}),
		getNodeParameter: (name, i, fallback) => (name in params ? params[name] : fallback),
		getCurrentNodeParameter: (name) => params[name],
		getCredentials: async () => ({ apiKey: 'secret', baseUrl: 'https://api.test/v1/' }),
		continueOnFail: () => continueOnFail,
		helpers: {
			httpRequestWithAuthentication: async (cred, opts) => {
				assert.equal(cred, 'mailMergicApi');
				return respond(opts, true);
			},
			httpRequest: async (opts) => respond(opts, false),
			prepareBinaryData: async (buffer, fileName, mimeType) => ({
				data: buffer.toString('base64'),
				fileName,
				mimeType,
			}),
		},
	};
}

const run = (ctx) => new MailMergic().execute.call(ctx);

test('placeholderColumns follows the Zapier rules', () => {
	assert.deepEqual(placeholderColumns(PDF_PLACEHOLDERS), ['First', 'Last', 'Grade', 'Course']);
	assert.deepEqual(placeholderColumns(undefined), []);
});

test('buildPlaceholders: strings, dates, no empties, optional column filter', () => {
	const date = new Date('2026-12-01T00:00:00.000Z');
	assert.deepEqual(buildPlaceholders({ A: 'x', B: 2, C: null, D: undefined, E: date, '': 'no' }), [
		{ name: 'A', value: 'x' },
		{ name: 'B', value: '2' },
		{ name: 'E', value: '2026-12-01T00:00:00.000Z' },
	]);
	assert.deepEqual(buildPlaceholders({ A: 'x', other: 'y' }, ['A']), [{ name: 'A', value: 'x' }]);
});

test('credential: API key is a password, sent as X-API-KEY, tested on /apiKeys/validate', () => {
	const c = new MailMergicApi();
	assert.equal(c.properties.find((p) => p.name === 'apiKey').typeOptions.password, true);
	assert.equal(c.authenticate.properties.headers['X-API-KEY'], '={{$credentials.apiKey}}');
	assert.equal(c.test.request.url, '/apiKeys/validate');
});

test('resource mapper: one string field per template column', async () => {
	const ctx = fakeContext({
		params: { templateId: 'abc' },
		routes: {
			'GET https://api.test/v1/templates/abc/placeholders': {
				templateType: 'pdf',
				placeholders: PDF_PLACEHOLDERS,
			},
		},
	});
	const { fields } = await methods.getTemplateColumns.call(ctx);
	assert.deepEqual(
		fields.map((f) => [f.id, f.type, f.display]),
		[
			['First', 'string', true],
			['Last', 'string', true],
			['Grade', 'string', true],
			['Course', 'string', true],
		],
	);
	assert.deepEqual(await methods.getTemplateColumns.call(fakeContext()), { fields: [] });
});

test('template search filters by name; senders list emails', async () => {
	const ctx = fakeContext({
		routes: {
			'GET https://api.test/v1/templates': [
				{ id: 'a', name: 'Certificate' },
				{ id: 'b', name: 'Invoice' },
			],
			'GET https://api.test/v1/senders': [{ id: 's1', email: 'team@example.org' }],
		},
	});
	assert.deepEqual((await methods.searchTemplates.call(ctx, 'cert')).results, [
		{ name: 'Certificate', value: 'a' },
	]);
	assert.deepEqual(await methods.getSenders.call(ctx), [
		{ name: 'team@example.org', value: 'team@example.org' },
	]);
});

test('Generate: mapped columns → merge, then an UNAUTHENTICATED download into binary', async () => {
	const ctx = fakeContext({
		params: {
			resource: 'document',
			operation: 'generate',
			templateId: 'abc',
			columns: {
				mappingMode: 'defineBelow',
				value: { First: 'Ada', Last: 'Lovelace', Grade: null },
			},
			options: { formOutput: 'flatten', documentName: 'cert', openPassword: 'open' },
		},
		routes: {
			'POST https://api.test/v1/templates/abc/merges': MERGE,
			'GET https://storage.example/f.pdf': Buffer.from('%PDF-1.7'),
		},
	});
	const [[out]] = await run(ctx);
	const [merge, download] = ctx.calls;
	assert.equal(merge.authed, true);
	assert.deepEqual(merge.body, {
		placeholders: [
			{ name: 'First', value: 'Ada' },
			{ name: 'Last', value: 'Lovelace' },
		],
		formOutput: 'flatten',
		customDocumentName: 'cert',
		passwordProtection: { read: 'open', modify: '' },
	});
	assert.equal(download.authed, false);
	assert.equal(download.encoding, 'arraybuffer');
	assert.equal(out.json.mergeId, 'mrg_1');
	assert.equal(out.binary.data.fileName, 'Ada Lovelace.pdf');
	assert.equal(Buffer.from(out.binary.data.data, 'base64').toString(), '%PDF-1.7');
	assert.deepEqual(out.pairedItem, { item: 0 });
});

test('Generate with auto-mapping takes matching keys of the input item', async () => {
	const ctx = fakeContext({
		items: [{ json: { First: 'Ada', Email: 'ada@example.com', row_number: 2 } }],
		params: {
			resource: 'document',
			operation: 'generate',
			templateId: 'abc',
			columns: {
				mappingMode: 'autoMapInputData',
				value: null,
				schema: [{ id: 'First' }, { id: 'Last' }],
			},
			options: { download: false },
		},
		routes: { 'POST https://api.test/v1/templates/abc/merges': MERGE },
	});
	await run(ctx);
	assert.equal(ctx.calls.length, 1, 'no download when switched off');
	assert.deepEqual(ctx.calls[0].body.placeholders, [{ name: 'First', value: 'Ada' }]);
});

test('Generate and Email sends the email block', async () => {
	const ctx = fakeContext({
		params: {
			resource: 'document',
			operation: 'generateAndEmail',
			templateId: 'tmpl_abc',
			columns: { mappingMode: 'defineBelow', value: { First: 'Ada' } },
			options: { download: false },
			senderEmail: 'team@example.org',
			to: 'ada@example.com',
			subject: 'Your certificate',
			message: 'Hi Ada',
			emailOptions: { senderName: 'Team', cc: 'boss@example.org' },
		},
		routes: {
			'POST https://api.test/v1/templates/tmpl_abc/merges': {
				...MERGE,
				email: { status: 'accepted' },
			},
		},
	});
	await run(ctx);
	assert.deepEqual(ctx.calls[0].body.email, {
		isEnabled: true,
		to: 'ada@example.com',
		cc: 'boss@example.org',
		bcc: '',
		from: { email: 'team@example.org', name: 'Team' },
		subject: 'Your certificate',
		content: 'Hi Ada',
	});
});

test('no column values is a clear error before any API call; continueOnFail keeps going', async () => {
	const params = {
		resource: 'document',
		operation: 'generate',
		templateId: 'abc',
		columns: { mappingMode: 'defineBelow', value: {} },
	};
	const ctx = fakeContext({ params });
	await assert.rejects(run(ctx), /Map at least one column/);
	assert.equal(ctx.calls.length, 0);
	const soft = fakeContext({ params, continueOnFail: true });
	const [[out]] = await run(soft);
	assert.match(out.json.error, /Map at least one column/);
});

test('Template: Get Many respects the limit', async () => {
	const ctx = fakeContext({
		params: { resource: 'template', operation: 'getAll', returnAll: false, limit: 1 },
		routes: {
			'GET https://api.test/v1/templates': [
				{ id: 'a', name: 'Certificate', templateType: 'pdf', storageName: 'x' },
				{ id: 'b', name: 'Invoice', templateType: 'sfdt' },
			],
		},
	});
	const [out] = await run(ctx);
	assert.deepEqual(
		out.map((o) => o.json),
		[{ id: 'a', name: 'Certificate', templateType: 'pdf' }],
	);
});
