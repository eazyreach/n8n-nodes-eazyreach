import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { CREDENTIAL_NAME } from './GenericFunctions';
import type { OperationHandler } from './GenericFunctions';
import { accountOperations, accountProperties } from './resources/account';
import { bulkJobOperations, bulkJobProperties } from './resources/bulkJob';
import { companyOperations, companyProperties } from './resources/company';
import { directorOperations, directorProperties } from './resources/director';
import { historyOperations, historyProperties } from './resources/history';
import { peopleSearchOperations, peopleSearchProperties } from './resources/peopleSearch';
import { personOperations, personProperties } from './resources/person';

const HANDLERS: Record<string, Record<string, OperationHandler>> = {
	account: accountOperations,
	bulkJob: bulkJobOperations,
	company: companyOperations,
	director: directorOperations,
	history: historyOperations,
	peopleSearch: peopleSearchOperations,
	person: personOperations,
};

export class EazyReach implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'EazyReach',
		name: 'eazyReach',
		icon: { light: 'file:eazyreach.svg', dark: 'file:eazyreach.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Find work emails, personal emails and phone numbers from a LinkedIn profile, search people, look up Indian company directors by DIN or CIN, and read your lookup history',
		defaults: {
			name: 'EazyReach',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: CREDENTIAL_NAME,
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Account', value: 'account' },
					{ name: 'Bulk Job', value: 'bulkJob' },
					{ name: 'Company (CIN)', value: 'company' },
					{ name: 'Director (DIN)', value: 'director' },
					{ name: 'History', value: 'history' },
					{ name: 'People Search', value: 'peopleSearch' },
					{ name: 'Person (LinkedIn)', value: 'person' },
				],
				default: 'person',
			},
			...personProperties,
			...peopleSearchProperties,
			...directorProperties,
			...historyProperties,
			...companyProperties,
			...bulkJobProperties,
			...accountProperties,
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;

				const handler = HANDLERS[resource]?.[operation];
				if (!handler) {
					throw new NodeOperationError(
						this.getNode(),
						`The operation "${operation}" is not known for the resource "${resource}"`,
						{ itemIndex },
					);
				}

				returnData.push(...(await handler.call(this, itemIndex)));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				// Both constructors hand back an error of their own kind unchanged, so the
				// messages built in GenericFunctions reach the user as written.
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		}

		return [returnData];
	}
}
