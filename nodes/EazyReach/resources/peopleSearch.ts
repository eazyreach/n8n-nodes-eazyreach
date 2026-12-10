import type { IDataObject, INodeExecutionData, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { eazyReachRequest, toItems, toList } from '../GenericFunctions';
import type { OperationHandler } from '../GenericFunctions';

const show = { resource: ['peopleSearch'] };
const showSearch = { resource: ['peopleSearch'], operation: ['search'] };

/** A search can reach the first 10,000 people, and one call returns at most 100. */
const MAX_REACHABLE = 10_000;
const PAGE_SIZE = 100;

/** Filters that take a list: typed as comma-separated text in n8n. */
const LIST_FILTERS = [
	'jobTitles',
	'excludeJobTitles',
	'departments',
	'locations',
	'excludeLocations',
	'companies',
	'excludeCompanies',
	'companyDomains',
	'excludeCompanyDomains',
	'companyLocations',
	'excludeCompanyLocations',
	'industries',
	'excludeIndustries',
	'keywords',
] as const;

const NUMBER_FILTERS = [
	'experienceMin',
	'experienceMax',
	'roleMonthsMin',
	'roleMonthsMax',
	'companyMonthsMin',
	'companyMonthsMax',
	'maxPerCompany',
	'foundedFrom',
	'foundedTo',
] as const;

const list = (
	displayName: string,
	name: (typeof LIST_FILTERS)[number],
	description: string,
	placeholder: string,
): INodeProperties => ({ displayName, name, type: 'string', default: '', placeholder, description });

const whole = (
	displayName: string,
	name: (typeof NUMBER_FILTERS)[number],
	description: string,
): INodeProperties => ({ displayName, name, type: 'number', default: 0, description });

export const peopleSearchProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show },
		options: [
			{
				name: 'Get Filter Values',
				value: 'getFilters',
				description: 'List the values the search filters accept. Free.',
				action: 'Get the values search filters accept',
			},
			{
				name: 'Search',
				value: 'search',
				description:
					'Find people by job title, seniority, company, industry and location. Each person returned is charged; revealing their email or phone is charged separately.',
				action: 'Search for people',
			},
		],
		default: 'search',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: MAX_REACHABLE },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: showSearch },
	},
	{
		displayName:
			'Each person returned is charged at your search rate, and revealing their email or phone is charged separately. Keep the limit small while testing.',
		name: 'limitNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: showSearch },
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		description: 'Add at least one filter. Lists are comma-separated.',
		displayOptions: { show: showSearch },
		options: [
			list(
				'Companies',
				'companies',
				'Company names, up to 100',
				'Razorpay, Zerodha',
			),
			list(
				'Company Domains',
				'companyDomains',
				'Company websites, up to 100',
				'razorpay.com, zerodha.com',
			),
			list(
				'Company Headquarters',
				'companyLocations',
				'Where the company is headquartered',
				'Bengaluru, Mumbai',
			),
			whole('Company Tenure Max (Months)', 'companyMonthsMax', 'Most months at the current company'),
			whole('Company Tenure Min (Months)', 'companyMonthsMin', 'Fewest months at the current company'),
			{
				displayName: 'Company Sizes',
				name: 'companySizes',
				type: 'multiOptions',
				default: [],
				description: 'Number of employees',
				options: [
					{ name: '1-10', value: '1-10' },
					{ name: '10000+', value: '10000+' },
					{ name: '1001-2000', value: '1001-2000' },
					{ name: '101-200', value: '101-200' },
					{ name: '11-20', value: '11-20' },
					{ name: '2001-5000', value: '2001-5000' },
					{ name: '201-500', value: '201-500' },
					{ name: '21-50', value: '21-50' },
					{ name: '5001-10000', value: '5001-10000' },
					{ name: '501-1000', value: '501-1000' },
					{ name: '51-100', value: '51-100' },
				],
			},
			list(
				'Departments',
				'departments',
				'Departments, for example Engineering & Technical. Use "Get Filter Values" to list them all.',
				'Engineering & Technical',
			),
			list(
				'Exclude Companies',
				'excludeCompanies',
				'Company names to leave out',
				'Acme Ltd',
			),
			list(
				'Exclude Company Domains',
				'excludeCompanyDomains',
				'Company websites to leave out',
				'acme.com',
			),
			list(
				'Exclude Company Headquarters',
				'excludeCompanyLocations',
				'Headquarters to leave out',
				'Delhi',
			),
			list(
				'Exclude Industries',
				'excludeIndustries',
				'Industries to leave out',
				'Staffing & Recruiting',
			),
			list(
				'Exclude Job Titles',
				'excludeJobTitles',
				'Job titles to leave out',
				'Intern, Assistant',
			),
			list('Exclude Locations', 'excludeLocations', 'Places to leave out', 'Delhi'),
			whole('Experience Max (Years)', 'experienceMax', 'Most years of total experience'),
			whole('Experience Min (Years)', 'experienceMin', 'Fewest years of total experience'),
			whole('Founded From (Year)', 'foundedFrom', 'Earliest year the company was founded'),
			whole('Founded To (Year)', 'foundedTo', 'Latest year the company was founded'),
			{
				displayName: 'Has Email',
				name: 'hasEmail',
				type: 'boolean',
				default: true,
				description: 'Whether to return only people with a verified work email on record',
			},
			{
				displayName: 'Has Mobile',
				name: 'hasMobile',
				type: 'boolean',
				default: true,
				description: 'Whether to return only people with a verified mobile on record',
			},
			list(
				'Industries',
				'industries',
				'Industries, for example Financial Services. Use "Get Filter Values" to list them all.',
				'Financial Services',
			),
			list(
				'Job Titles',
				'jobTitles',
				'Job titles, up to 50',
				'CTO, Head of Engineering',
			),
			{
				displayName: 'Job Title Match',
				name: 'jobTitleMatch',
				type: 'options',
				default: 'similar',
				description: 'How closely a job title has to match',
				options: [
					{ name: 'Contains', value: 'contains' },
					{ name: 'Exact', value: 'exact' },
					{ name: 'Similar', value: 'similar' },
				],
			},
			{
				displayName: 'Keywords Must All Match',
				name: 'keywordsAll',
				type: 'boolean',
				default: true,
				description: 'Whether the company has to match every keyword, not just one',
			},
			list(
				'Keywords',
				'keywords',
				'Words that describe the company, up to 20',
				'fintech, payments',
			),
			list(
				'Locations',
				'locations',
				'Where the person is: a city, state or country',
				'Bengaluru, Maharashtra',
			),
			whole('Max People per Company', 'maxPerCompany', 'Return at most this many people from one company'),
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				description: 'The person’s name',
			},
			whole('Role Tenure Max (Months)', 'roleMonthsMax', 'Most months in the current role'),
			whole('Role Tenure Min (Months)', 'roleMonthsMin', 'Fewest months in the current role'),
			{
				displayName: 'Seniority',
				name: 'seniority',
				type: 'multiOptions',
				default: [],
				options: [
					{ name: 'C-Suite', value: 'C-Suite' },
					{ name: 'Director', value: 'Director' },
					{ name: 'Entry', value: 'Entry' },
					{ name: 'Founder/Owner', value: 'Founder/Owner' },
					{ name: 'Head', value: 'Head' },
					{ name: 'Intern', value: 'Intern' },
					{ name: 'Manager', value: 'Manager' },
					{ name: 'Partner', value: 'Partner' },
					{ name: 'Senior', value: 'Senior' },
					{ name: 'Vice President', value: 'Vice President' },
				],
			},
		],
	},
	{
		displayName: 'Options',
		name: 'searchOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: showSearch },
		options: [
			{
				displayName: 'One Item per Page of Results',
				name: 'rawPages',
				type: 'boolean',
				default: false,
				description:
					'Whether to return the raw answer of each call (with the total, price and credits charged) instead of one item per person',
			},
		],
	},
];

/** The filters the user set → the body EazyReach expects. Empty ones are dropped. */
function buildBody(filters: IDataObject): IDataObject {
	const body: IDataObject = {};

	for (const name of LIST_FILTERS) {
		const values = toList(filters[name]);
		if (values.length > 0) body[name] = values;
	}
	for (const name of ['seniority', 'companySizes'] as const) {
		const values = toList(filters[name]);
		if (values.length > 0) body[name] = values;
	}
	for (const name of NUMBER_FILTERS) {
		if (filters[name] !== undefined && filters[name] !== '') body[name] = Number(filters[name]);
	}
	if (typeof filters.name === 'string' && filters.name.trim() !== '') body.name = filters.name.trim();
	if (typeof filters.jobTitleMatch === 'string') body.jobTitleMatch = filters.jobTitleMatch;
	// "Only people with…" filters: sent when switched on. Off means no filter.
	for (const name of ['hasEmail', 'hasMobile', 'keywordsAll'] as const) {
		if (filters[name] === true) body[name] = true;
	}
	return body;
}

const search: OperationHandler = async function (itemIndex) {
	const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
	const limit = this.getNodeParameter('limit', itemIndex) as number;
	const options = this.getNodeParameter('searchOptions', itemIndex, {}) as IDataObject;

	const body = buildBody(filters);
	// "Job Title Match" alone is not a search.
	const meaningful = Object.keys(body).filter((key) => key !== 'jobTitleMatch');
	if (meaningful.length === 0) {
		throw new NodeOperationError(
			this.getNode(),
			'Add at least one filter. EazyReach does not run a search without one.',
			{ itemIndex },
		);
	}

	const out: INodeExecutionData[] = [];
	let offset = 0;

	while (offset < limit && offset < MAX_REACHABLE) {
		const wanted = Math.min(PAGE_SIZE, limit - offset);
		const response = await eazyReachRequest.call(
			this,
			'POST',
			'/b2b/people-search',
			{ body: { ...body, offset, limit: wanted } },
			itemIndex,
		);

		const people = Array.isArray(response.people) ? (response.people as IDataObject[]) : [];

		if (options.rawPages === true) {
			out.push(...toItems.call(this, response, itemIndex));
		} else {
			out.push(...toItems.call(this, people, itemIndex));
		}

		offset += wanted;
		const total = Number(response.total ?? 0);
		if (people.length < wanted || (total > 0 && offset >= total)) break;
	}

	return out;
};

const getFilters: OperationHandler = async function (itemIndex) {
	const response = await eazyReachRequest.call(
		this,
		'GET',
		'/b2b/people-search/filters',
		{},
		itemIndex,
	);
	return toItems.call(this, response, itemIndex);
};

export const peopleSearchOperations: Record<string, OperationHandler> = { search, getFilters };
