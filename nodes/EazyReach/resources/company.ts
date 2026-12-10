import type { IDataObject, INodeProperties } from 'n8n-workflow';
import { eazyReachRequest, parseCin, toItems } from '../GenericFunctions';
import type { OperationHandler } from '../GenericFunctions';

const show = { resource: ['company'] };

export const companyProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show },
		options: [
			{
				name: 'Get Directors',
				value: 'getDirectors',
				description:
					'Find a company’s name, registered email and directors (with their DINs) from its CIN. Charged only when directors are found; a repeat lookup is free.',
				action: 'Get directors of a company',
			},
		],
		default: 'getDirectors',
	},
	{
		displayName: 'CIN',
		name: 'cin',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'U72900KA2015PTC000001',
		description: 'The company’s 21-character Corporate Identification Number',
		displayOptions: { show },
	},
	{
		displayName: 'Options',
		name: 'companyOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show },
		options: [
			{
				displayName: 'One Item per Director',
				name: 'splitDirectors',
				type: 'boolean',
				default: false,
				description:
					'Whether to return one item for each director, with the company details copied onto it, instead of one item for the whole company. Useful before "Director → Get Emails".',
			},
		],
	},
];

const getDirectors: OperationHandler = async function (itemIndex) {
	const cin = parseCin.call(this, this.getNodeParameter('cin', itemIndex), itemIndex);
	const options = this.getNodeParameter('companyOptions', itemIndex, {}) as IDataObject;

	const response = await eazyReachRequest.call(
		this,
		'POST',
		'/b2b/cin-directors',
		{ body: { cin } },
		itemIndex,
	);

	const directors = Array.isArray(response.directors) ? (response.directors as IDataObject[]) : [];
	if (options.splitDirectors === true && directors.length > 0) {
		const company: IDataObject = { ...response };
		delete company.directors;
		return toItems.call(
			this,
			directors.map((director) => ({ ...company, ...director })),
			itemIndex,
		);
	}
	return toItems.call(this, response, itemIndex);
};

export const companyOperations: Record<string, OperationHandler> = { getDirectors };
