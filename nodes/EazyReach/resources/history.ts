import type { IDataObject, INodeProperties } from 'n8n-workflow';
import { sleep } from 'n8n-workflow';
import { eazyReachRequest, toItems, toList } from '../GenericFunctions';
import type { OperationHandler } from '../GenericFunctions';

const show = { resource: ['history'] };
const showGetAll = { resource: ['history'], operation: ['getAll'] };

/** The most rows one request returns. */
const PAGE_SIZE = 100;
/** EazyReach allows 60 history requests a minute; one a second keeps a long read inside that. */
const PAUSE_BETWEEN_PAGES_MS = 1_100;

export const historyProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				description:
					'Read the lookups made on your account: when, what for, what came back and who ran each one. Newest first. Free.',
				action: 'Get many lookups from history',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: showGetAll },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...showGetAll, returnAll: [false] } },
	},
	{
		displayName: 'Filters',
		name: 'historyFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: showGetAll },
		options: [
			{
				displayName: 'Channel',
				name: 'channel',
				type: 'options',
				default: 'api',
				description: 'Where the lookup came from',
				options: [
					{ name: 'API', value: 'api' },
					{ name: 'Bulk', value: 'bulk' },
					{ name: 'Dashboard', value: 'dashboard' },
					{ name: 'Extension', value: 'extension' },
					{ name: 'MCP', value: 'mcp' },
				],
			},
			{
				displayName: 'End Date',
				name: 'endDate',
				type: 'dateTime',
				default: '',
				description: 'Only lookups up to this time. A time without a zone is read as UTC.',
			},
			{
				displayName: 'Lookup Types',
				name: 'lookupTypes',
				type: 'multiOptions',
				default: [],
				description: 'Only these kinds of lookup. Leave empty for all.',
				options: [
					{ name: 'DIN Email', value: 'din_email' },
					{ name: 'DIN Phone', value: 'din_phone' },
					{ name: 'LinkedIn Personal Email', value: 'unifiedLinkedinPersonalEmails' },
					{ name: 'LinkedIn Phone', value: 'linkedin_phone' },
					{ name: 'LinkedIn Work Email', value: 'linkedin_email' },
				],
			},
			{
				displayName: 'Start Date',
				name: 'startDate',
				type: 'dateTime',
				default: '',
				description: 'Only lookups on or after this time. A time without a zone is read as UTC.',
			},
			{
				displayName: 'Team Members',
				name: 'members',
				type: 'string',
				default: '',
				placeholder: '+919876543210, +919812345678',
				description:
					'Only lookups run by these people on your team, by phone number with the country code, separated by commas. Up to 20. A number that is not on your team is refused.',
			},
		],
	},
];

/**
 * n8n's date picker gives "2026-12-01T00:00:00", with no zone. EazyReach wants a zone (or a plain
 * date), so a time without one is read as UTC.
 */
function toApiTime(value: unknown): string | undefined {
	const text = String(value ?? '').trim();
	if (text === '') return undefined;
	if (/^\d{4}-\d{2}-\d{2}$/.test(text) || /(?:[zZ]|[+-]\d{2}:\d{2})$/.test(text)) return text;
	return `${text}Z`;
}

const getAll: OperationHandler = async function (itemIndex) {
	const returnAll = this.getNodeParameter('returnAll', itemIndex, false) as boolean;
	const limit = returnAll
		? Number.POSITIVE_INFINITY
		: (this.getNodeParameter('limit', itemIndex, 50) as number);
	const filters = this.getNodeParameter('historyFilters', itemIndex, {}) as IDataObject;

	const qs: IDataObject = {};
	const start = toApiTime(filters.startDate);
	if (start) qs.start_date = start;
	const end = toApiTime(filters.endDate);
	if (end) qs.end_date = end;
	const types = toList(filters.lookupTypes);
	if (types.length > 0) qs.type = types.join(',');
	if (filters.channel) qs.channel = String(filters.channel);
	const members = toList(filters.members);
	if (members.length > 0) qs.member = members.join(',');

	const rows: IDataObject[] = [];
	let cursor: string | undefined;
	// Pages follow `next_cursor`, which marks a place in the list: lookups made while this
	// runs do not repeat or skip a row, as an offset would.
	for (;;) {
		const response = await eazyReachRequest.call(
			this,
			'GET',
			'/b2b/history',
			{
				qs: {
					...qs,
					limit: Math.min(PAGE_SIZE, limit - rows.length),
					...(cursor ? { cursor } : {}),
				},
			},
			itemIndex,
		);
		rows.push(...((response.rows as IDataObject[] | undefined) ?? []));
		cursor = typeof response.next_cursor === 'string' ? response.next_cursor : undefined;
		if (response.has_more !== true || !cursor || rows.length >= limit) break;
		await sleep(PAUSE_BETWEEN_PAGES_MS);
	}

	return toItems.call(this, rows, itemIndex);
};

export const historyOperations: Record<string, OperationHandler> = { getAll };
