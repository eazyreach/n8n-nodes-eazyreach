import type { INodeProperties } from 'n8n-workflow';
import { eazyReachRequest, toItems } from '../GenericFunctions';
import type { OperationHandler } from '../GenericFunctions';

const show = { resource: ['account'] };

export const accountProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show },
		options: [
			{
				name: 'Get Wallet Balance',
				value: 'getBalance',
				description: 'Read what is left in your EazyReach wallet. Free.',
				action: 'Get the wallet balance',
			},
		],
		default: 'getBalance',
	},
];

const getBalance: OperationHandler = async function (itemIndex) {
	const response = await eazyReachRequest.call(this, 'GET', '/eazyreach/getBalance', {}, itemIndex);

	// EazyReach answers in paise (100 paise = ₹1). Add the rupee figure beside it.
	const paise = Number(response.amount);
	const out = Number.isFinite(paise)
		? { ...response, balancePaise: paise, balanceInr: paise / 100 }
		: response;
	return toItems.call(this, out, itemIndex);
};

export const accountOperations: Record<string, OperationHandler> = { getBalance };
