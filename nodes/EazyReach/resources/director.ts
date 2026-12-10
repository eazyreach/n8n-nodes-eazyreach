import type { INodeProperties } from 'n8n-workflow';
import { eazyReachRequest, parseDin, toItems } from '../GenericFunctions';
import type { OperationHandler } from '../GenericFunctions';

const show = { resource: ['director'] };

export const directorProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show },
		options: [
			{
				name: 'Get Emails',
				value: 'getEmails',
				description:
					'Find the email addresses linked to a director. Charged only when one is found; a repeat lookup is free.',
				action: 'Get emails for a director',
			},
			{
				name: 'Get Phone Numbers',
				value: 'getPhones',
				description:
					'Find the phone numbers linked to a director. Charged only when one is found; a repeat lookup is free.',
				action: 'Get phone numbers for a director',
			},
		],
		default: 'getEmails',
	},
	{
		displayName: 'DIN',
		name: 'din',
		type: 'string',
		required: true,
		default: '',
		placeholder: '00000001',
		description:
			'The director’s Director Identification Number (DIN) from the Ministry of Corporate Affairs. Leading zeros are fine, so a DIN from "Company → Get Directors" can be used as it is.',
		displayOptions: { show },
	},
];

const lookup =
	(path: string): OperationHandler =>
	async function (itemIndex) {
		const dinNumber = parseDin.call(this, this.getNodeParameter('din', itemIndex), itemIndex);
		const response = await eazyReachRequest.call(
			this,
			'POST',
			path,
			{ body: { din_number: dinNumber } },
			itemIndex,
		);
		return toItems.call(this, response, itemIndex);
	};

export const directorOperations: Record<string, OperationHandler> = {
	getEmails: lookup('/b2b/din-emails'),
	getPhones: lookup('/b2b/din-phones'),
};
