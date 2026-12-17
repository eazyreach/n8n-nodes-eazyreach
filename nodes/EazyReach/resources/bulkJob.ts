import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';
import { NodeOperationError, sleep } from 'n8n-workflow';
import { eazyReachRequest, requireText, toItems, toList } from '../GenericFunctions';
import type { OperationHandler } from '../GenericFunctions';

const show = { resource: ['bulkJob'] };
const START_OPERATIONS = ['startCin', 'startDin', 'startLinkedin'];
const showStart = { resource: ['bulkJob'], operation: START_OPERATIONS };
const showFields = (operation: string) => ({ resource: ['bulkJob'], operation: [operation] });

const DEFAULT_POLL_SECONDS = 10;
const DEFAULT_MAX_WAIT_MINUTES = 10;

export const bulkJobProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show },
		options: [
			{
				name: 'Control',
				value: 'control',
				description: 'Pause, resume, cancel or re-run a job',
				action: 'Control a bulk job',
			},
			{
				name: 'Estimate Cost',
				value: 'estimate',
				description: 'See the most a CIN or DIN file can cost before you send it. Free.',
				action: 'Estimate the cost of a bulk job',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Read a job’s progress and rows, optionally waiting until it ends',
				action: 'Get a bulk job',
			},
			{
				name: 'Start CIN Enrichment',
				value: 'startCin',
				description: 'Turn a sheet of company CINs into names, registered emails and directors',
				action: 'Start a CIN enrichment job',
			},
			{
				name: 'Start DIN Enrichment',
				value: 'startDin',
				description: 'Turn a sheet of director DINs into emails and phone numbers',
				action: 'Start a DIN enrichment job',
			},
			{
				name: 'Start LinkedIn Batch',
				value: 'startLinkedinBatch',
				description:
					'Look up up to 100 LinkedIn profiles sent as a list: work emails, personal emails and phones, with what we know about each person',
				action: 'Start a batch of profile lookups',
			},
			{
				name: 'Start LinkedIn Enrichment',
				value: 'startLinkedin',
				description: 'Turn a sheet of LinkedIn profiles into work emails, personal emails and phones',
				action: 'Start a profile enrichment job',
			},
		],
		default: 'get',
	},

	// ── Start: where the file comes from ────────────────────────────────────
	{
		displayName: 'File From',
		name: 'inputSource',
		type: 'options',
		default: 'binary',
		displayOptions: { show: showStart },
		options: [
			{
				name: 'Binary Data',
				value: 'binary',
				description: 'A CSV or XLSX file from an earlier node, such as Read/Write Files or HTTP Request',
			},
			{
				name: 'File URL',
				value: 'fileUrl',
				description: 'A public link that EazyReach downloads',
			},
		],
	},
	{
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		default: 'data',
		required: true,
		description: 'Name of the binary field that holds the CSV or XLSX file',
		displayOptions: { show: { ...showStart, inputSource: ['binary'] } },
	},
	{
		displayName: 'File URL',
		name: 'fileUrl',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'https://example.com/leads.csv',
		description: 'A public http or https link to a CSV or XLSX file, with a header row',
		displayOptions: { show: { ...showStart, inputSource: ['fileUrl'] } },
	},
	{
		displayName: 'Fields',
		name: 'linkedinFields',
		type: 'multiOptions',
		default: [],
		description: 'What to look up. Leave empty for all three. Each is charged only when found.',
		displayOptions: { show: showFields('startLinkedin') },
		options: [
			{ name: 'Personal Email', value: 'PERSONAL_EMAIL' },
			{ name: 'Phone', value: 'PHONE' },
			{ name: 'Work Email', value: 'WORK_EMAIL' },
		],
	},
	{
		displayName: 'Fields',
		name: 'dinFields',
		type: 'multiOptions',
		default: [],
		description: 'What to look up. Leave empty for both. Each is charged only when found.',
		displayOptions: { show: showFields('startDin') },
		options: [
			{ name: 'Director Email', value: 'DIN_EMAIL' },
			{ name: 'Director Phone', value: 'DIN_PHONE' },
		],
	},
	// ── Start a LinkedIn batch: a list of links, not a file ─────────────────
	{
		displayName: 'LinkedIn URLs',
		name: 'linkedinUrls',
		type: 'string',
		typeOptions: { rows: 5 },
		default: '',
		required: true,
		placeholder: 'https://www.linkedin.com/in/priya-sharma',
		description:
			'The profiles to look up, one link per line or separated by commas. Up to 100. For a longer list, use Start LinkedIn Enrichment with a file.',
		displayOptions: { show: showFields('startLinkedinBatch') },
	},
	{
		displayName: 'Fields',
		name: 'batchFields',
		type: 'multiOptions',
		default: [],
		description: 'What to look up. Leave empty for all three. Each is charged only when found.',
		displayOptions: { show: showFields('startLinkedinBatch') },
		options: [
			{ name: 'Personal Email', value: 'PERSONAL_EMAIL' },
			{ name: 'Phone', value: 'PHONE' },
			{ name: 'Work Email', value: 'WORK_EMAIL' },
		],
	},
	{
		displayName: 'Options',
		name: 'startOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: showStart },
		options: [
			{
				displayName: 'Identifier Column',
				name: 'identifierColumn',
				type: 'string',
				default: '',
				description:
					'The column that holds the CIN, DIN or LinkedIn link. Leave empty and EazyReach finds it by its header.',
			},
		],
	},

	// ── Get / Control ───────────────────────────────────────────────────────
	{
		displayName: 'Job ID',
		name: 'jobId',
		type: 'string',
		default: '',
		required: true,
		description: 'The "job_id" returned when the job was started',
		displayOptions: { show: { resource: ['bulkJob'], operation: ['get', 'control'] } },
	},
	{
		displayName: 'Action',
		name: 'jobAction',
		type: 'options',
		default: 'pause',
		displayOptions: { show: showFields('control') },
		options: [
			{
				name: 'Cancel',
				value: 'cancel',
				description: 'Stop the job for good. Rows that ran stay charged; the rest are not charged.',
			},
			{
				name: 'Pause',
				value: 'pause',
				description: 'Stop starting new rows. Rows already running finish.',
			},
			{
				name: 'Re-Run',
				value: 'rerun',
				description: 'Run every row of a finished LinkedIn job again. Rows you already have are free.',
			},
			{
				name: 'Resume',
				value: 'resume',
				description: 'Run the rest of a paused job. A row you were already charged for is free.',
			},
			{
				name: 'Retry Failed Rows',
				value: 'retry',
				description: 'Run a finished LinkedIn job’s failed rows again',
			},
		],
	},
	{
		displayName: 'Wait for Completion',
		name: 'waitForCompletion',
		type: 'boolean',
		default: false,
		description:
			'Whether to keep checking until the job ends, then return it. A paused job returns at once, since it needs a Resume.',
		displayOptions: { show: showFields('get') },
	},
	{
		displayName: 'Check Every (Seconds)',
		name: 'pollSeconds',
		type: 'number',
		typeOptions: { minValue: 5 },
		default: DEFAULT_POLL_SECONDS,
		displayOptions: { show: { ...showFields('get'), waitForCompletion: [true] } },
	},
	{
		displayName: 'Give Up After (Minutes)',
		name: 'maxWaitMinutes',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: DEFAULT_MAX_WAIT_MINUTES,
		description:
			'If the job is still running after this long, return it as it is. The job keeps running; read it again later.',
		displayOptions: { show: { ...showFields('get'), waitForCompletion: [true] } },
	},
	{
		displayName: 'Options',
		name: 'getOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: showFields('get') },
		options: [
			{
				displayName: 'One Item per Row',
				name: 'splitRows',
				type: 'boolean',
				default: false,
				description:
					'Whether to return one item for each row of the file, with the job’s ID added, instead of one item for the whole job',
			},
		],
	},

	// ── Estimate ────────────────────────────────────────────────────────────
	{
		displayName: 'File Type',
		name: 'estimateKind',
		type: 'options',
		default: 'din',
		displayOptions: { show: showFields('estimate') },
		options: [
			{ name: 'CIN', value: 'cin' },
			{ name: 'DIN', value: 'din' },
		],
	},
	{
		displayName: 'Number of Rows',
		name: 'estimateCount',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 100,
		required: true,
		displayOptions: { show: showFields('estimate') },
	},
	{
		displayName: 'Fields',
		name: 'estimateFields',
		type: 'multiOptions',
		default: ['DIN_EMAIL', 'DIN_PHONE'],
		description: 'The fields you will ask for. With none, the estimate for a DIN file is 0.',
		displayOptions: { show: { ...showFields('estimate'), estimateKind: ['din'] } },
		options: [
			{ name: 'Director Email', value: 'DIN_EMAIL' },
			{ name: 'Director Phone', value: 'DIN_PHONE' },
		],
	},
];

// ── Multipart without a dependency ──────────────────────────────────────────

/** A multipart/form-data body, built by hand so the package needs no runtime dependency. */
function multipart(
	fields: Record<string, string>,
	file: { name: string; type: string; data: Buffer },
): { body: Buffer; contentType: string } {
	const boundary = `----eazyreach${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
	const quote = (text: string) => text.replace(/[\r\n"]/g, '_');
	const parts: Buffer[] = [];

	for (const [name, value] of Object.entries(fields)) {
		parts.push(
			Buffer.from(
				`--${boundary}\r\nContent-Disposition: form-data; name="${quote(name)}"\r\n\r\n${value}\r\n`,
			),
		);
	}
	parts.push(
		Buffer.from(
			`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${quote(file.name)}"\r\nContent-Type: ${file.type}\r\n\r\n`,
		),
		file.data,
		Buffer.from(`\r\n--${boundary}--\r\n`),
	);

	return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}

// ── Start ───────────────────────────────────────────────────────────────────

type Kind = 'linkedin' | 'din' | 'cin';

const startJob =
	(kind: Kind): OperationHandler =>
	async function (itemIndex) {
		const source = this.getNodeParameter('inputSource', itemIndex) as 'binary' | 'fileUrl';
		const options = this.getNodeParameter('startOptions', itemIndex, {}) as IDataObject;
		const identifierColumn = String(options.identifierColumn ?? '').trim();
		const fields =
			kind === 'cin'
				? []
				: toList(this.getNodeParameter(kind === 'din' ? 'dinFields' : 'linkedinFields', itemIndex, []));

		const path = kind === 'cin' ? '/eazyreach/bulk-cin' : '/eazyreach/bulk-file';

		if (source === 'fileUrl') {
			const fileUrl = requireText.call(
				this,
				this.getNodeParameter('fileUrl', itemIndex),
				'File URL',
				itemIndex,
			);
			// For a JSON request the docs want `mode` and the column in the query string.
			const qs: IDataObject = {};
			if (kind !== 'cin') qs.mode = kind;
			if (identifierColumn) qs.identifier_column = identifierColumn;

			const body: IDataObject = { file_url: fileUrl };
			if (fields.length > 0) body.fields = fields;

			const response = await eazyReachRequest.call(this, 'POST', path, { body, qs }, itemIndex);
			return toItems.call(this, response, itemIndex);
		}

		const binaryName = requireText.call(
			this,
			this.getNodeParameter('binaryPropertyName', itemIndex),
			'Input Binary Field',
			itemIndex,
		);
		const binary = this.helpers.assertBinaryData(itemIndex, binaryName);
		const data = await this.helpers.getBinaryDataBuffer(itemIndex, binaryName);
		const name = binary.fileName ?? 'file.csv';
		if (!/\.(csv|xlsx)$/i.test(name)) {
			throw new NodeOperationError(
				this.getNode(),
				`EazyReach reads .csv and .xlsx files. "${name}" is neither (an .xls file is not accepted).`,
				{ itemIndex },
			);
		}

		// For an upload they are form fields.
		const form: Record<string, string> = {};
		if (kind !== 'cin') form.mode = kind;
		if (identifierColumn) form.identifier_column = identifierColumn;
		if (fields.length > 0) form.fields = JSON.stringify(fields);

		const { body, contentType } = multipart(form, {
			name,
			type: binary.mimeType || 'application/octet-stream',
			data,
		});
		const response = await eazyReachRequest.call(
			this,
			'POST',
			path,
			{ body, headers: { 'Content-Type': contentType } },
			itemIndex,
		);
		return toItems.call(this, response, itemIndex);
	};

// ── Start a LinkedIn batch ──────────────────────────────────────────────────

/** The most links one batch carries; EazyReach refuses more (`too_many_urls`). */
const MAX_BATCH_URLS = 100;

/** "a\nb", "a, b" or ["a","b"] → ["a","b"], with blanks dropped. */
function toUrlList(value: unknown): string[] {
	const parts = Array.isArray(value) ? value : String(value ?? '').split(/[\n,]+/);
	return parts.map((part) => String(part).trim()).filter((part) => part !== '');
}

const startLinkedinBatch: OperationHandler = async function (itemIndex) {
	const urls = toUrlList(this.getNodeParameter('linkedinUrls', itemIndex));
	if (urls.length === 0) {
		throw new NodeOperationError(this.getNode(), 'LinkedIn URLs is required', { itemIndex });
	}
	// Checked here, before any call, so a list that is too long never starts a job.
	if (urls.length > MAX_BATCH_URLS) {
		throw new NodeOperationError(
			this.getNode(),
			`A batch can carry up to ${MAX_BATCH_URLS} LinkedIn URLs. This one has ${urls.length}.`,
			{
				itemIndex,
				description:
					'For a longer list, use Start LinkedIn Enrichment with a file (up to 5,000 rows), or split the list into batches.',
			},
		);
	}

	const fields = toList(this.getNodeParameter('batchFields', itemIndex, []));
	const body: IDataObject = { linkedinUrls: urls };
	if (fields.length > 0) body.fields = fields;

	const response = await eazyReachRequest.call(
		this,
		'POST',
		'/eazyreach/bulk-reveal/async',
		{ body },
		itemIndex,
	);
	return toItems.call(this, response, itemIndex);
};

// ── Get ─────────────────────────────────────────────────────────────────────

/** A job we can stop asking about. A cancelled job is final only once its last rows are saved. */
function isSettled(job: IDataObject): boolean {
	switch (job.status) {
		case 'completed':
		case 'failed':
		case 'paused':
			return true;
		case 'cancelled':
			return Boolean(job.completed_at);
		default:
			return false;
	}
}

/** Rows of a finished job are in `results.rows`; while a LinkedIn job runs `results` is the array. */
function rowsOf(job: IDataObject): IDataObject[] {
	const results = job.results as IDataObject | IDataObject[] | null | undefined;
	if (Array.isArray(results)) return results.filter((row) => row !== null);
	if (results && Array.isArray(results.rows)) return results.rows as IDataObject[];
	return [];
}

async function readJob(this: IExecuteFunctions, jobId: string, itemIndex: number) {
	return eazyReachRequest.call(
		this,
		'GET',
		`/eazyreach/bulk-jobs/${encodeURIComponent(jobId)}`,
		{},
		itemIndex,
	);
}

const getJob: OperationHandler = async function (itemIndex) {
	const jobId = requireText.call(this, this.getNodeParameter('jobId', itemIndex), 'Job ID', itemIndex);
	const wait = this.getNodeParameter('waitForCompletion', itemIndex, false) as boolean;
	const options = this.getNodeParameter('getOptions', itemIndex, {}) as IDataObject;

	let job = await readJob.call(this, jobId, itemIndex);

	if (wait && !isSettled(job)) {
		const pollMs =
			Number(this.getNodeParameter('pollSeconds', itemIndex, DEFAULT_POLL_SECONDS)) * 1000;
		const deadline =
			Date.now() +
			Number(this.getNodeParameter('maxWaitMinutes', itemIndex, DEFAULT_MAX_WAIT_MINUTES)) * 60_000;

		while (!isSettled(job) && Date.now() < deadline) {
			await sleep(pollMs);
			job = await readJob.call(this, jobId, itemIndex);
		}
	}

	if (options.splitRows === true) {
		const rows = rowsOf(job);
		if (rows.length > 0) {
			const items: INodeExecutionData[] = toItems.call(
				this,
				rows.map((row) => ({ job_id: jobId, ...row })),
				itemIndex,
			);
			return items;
		}
	}
	return toItems.call(this, job, itemIndex);
};

// ── Control / Estimate ──────────────────────────────────────────────────────

const control: OperationHandler = async function (itemIndex) {
	const jobId = requireText.call(this, this.getNodeParameter('jobId', itemIndex), 'Job ID', itemIndex);
	const action = this.getNodeParameter('jobAction', itemIndex) as string;
	const response = await eazyReachRequest.call(
		this,
		'POST',
		`/eazyreach/bulk-jobs/${encodeURIComponent(jobId)}/${action}`,
		{},
		itemIndex,
	);
	return toItems.call(this, response, itemIndex);
};

const estimate: OperationHandler = async function (itemIndex) {
	const kind = this.getNodeParameter('estimateKind', itemIndex) as 'cin' | 'din';
	const count = this.getNodeParameter('estimateCount', itemIndex) as number;
	const body: IDataObject = { kind, count };
	if (kind === 'din') body.fields = toList(this.getNodeParameter('estimateFields', itemIndex, []));

	const response = await eazyReachRequest.call(
		this,
		'POST',
		'/eazyreach/bulk-estimate-din',
		{ body },
		itemIndex,
	);
	return toItems.call(this, response, itemIndex);
};

export const bulkJobOperations: Record<string, OperationHandler> = {
	startCin: startJob('cin'),
	startDin: startJob('din'),
	startLinkedin: startJob('linkedin'),
	startLinkedinBatch,
	get: getJob,
	control,
	estimate,
};
