import type { INodeProperties } from 'n8n-workflow';
import { eazyReachRequest, requireText, toItems } from '../GenericFunctions';
import type { OperationHandler } from '../GenericFunctions';

const show = { resource: ['person'] };

export const personProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show },
		options: [
			{
				name: 'Get Personal Emails',
				value: 'getPersonalEmails',
				description:
					'Find personal email addresses from a LinkedIn profile. Charged only when one is found; a repeat lookup is free. The result also has a person field with their role, location and company, when we hold them, at no charge.',
				action: 'Get personal emails for a person',
			},
			{
				name: 'Get Phone Numbers',
				value: 'getPhones',
				description:
					'Find phone numbers from a LinkedIn profile. Charged only when one is found; a repeat lookup is free. The result also has a person field with their role, location and company, when we hold them, at no charge.',
				action: 'Get phone numbers for a person',
			},
			{
				name: 'Get Work Emails',
				value: 'getWorkEmails',
				description:
					'Find work email addresses from a LinkedIn profile. Charged only when one is found; a repeat lookup is free. The result also has a person field with their role, location and company, when we hold them, at no charge.',
				action: 'Get work emails for a person',
			},
		],
		default: 'getWorkEmails',
	},
	{
		displayName: 'LinkedIn URL',
		name: 'linkedinUrl',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'https://www.linkedin.com/in/priya-sharma',
		description: 'The person’s LinkedIn profile. The full or the short form both work.',
		displayOptions: { show },
	},
];

const reveal =
	(path: string, extra: Record<string, string> = {}): OperationHandler =>
	async function (itemIndex) {
		const linkedinUrl = requireText.call(
			this,
			this.getNodeParameter('linkedinUrl', itemIndex),
			'LinkedIn URL',
			itemIndex,
		);
		const response = await eazyReachRequest.call(
			this,
			'POST',
			path,
			{ body: { linkedinUrl, ...extra } },
			itemIndex,
		);
		return toItems.call(this, response, itemIndex);
	};

export const personOperations: Record<string, OperationHandler> = {
	getWorkEmails: reveal('/b2b/linkedin-emails'),
	getPersonalEmails: reveal('/b2b/linkedin-emails', { emailType: 'personal' }),
	getPhones: reveal('/b2b/linkedin-phones'),
};
