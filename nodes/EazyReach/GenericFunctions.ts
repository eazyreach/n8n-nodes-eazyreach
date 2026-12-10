import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	INodeExecutionData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

export const CREDENTIAL_NAME = 'eazyReachApi';

/** One operation of the node: runs for one input item and returns its output items. */
export type OperationHandler = (
	this: IExecuteFunctions,
	itemIndex: number,
) => Promise<INodeExecutionData[]>;

/** A CIN lookup waits for the registry and can take 10 to 15 seconds. */
const REQUEST_TIMEOUT_MS = 120_000;

interface RequestOptions {
	body?: IDataObject | Buffer;
	qs?: IDataObject;
	headers?: IDataObject;
}

/** What EazyReach puts in an error body: `{ message, code }`, sometimes `error`. */
interface ApiErrorBody {
	message?: string;
	code?: string;
	error?: string;
}

/** Plain-language next step for the errors a customer can fix themselves. */
const HINTS: Record<string, string> = {
	api_access_disabled:
		'API access is switched off for this EazyReach account. Ask EazyReach support to turn it on.',
	section_disabled: 'Bulk enrich is switched off for this EazyReach account. Ask support to turn it on.',
	not_enabled: 'This feature is switched off for this EazyReach account. Ask support to turn it on.',
	zero_balance: 'Your EazyReach wallet is empty. Recharge it in the dashboard.',
	insufficient_credits: 'Your EazyReach wallet is too low for this call. Recharge it in the dashboard.',
	rate_limited: 'Too many requests. Wait a moment, or turn on Retry On Fail for this node.',
	busy: 'EazyReach is busy right now. Try again in a moment, or turn on Retry On Fail for this node.',
};

const STATUS_HINTS: Record<number, string> = {
	401: 'EazyReach did not accept the sign-in. Check the Client ID and Secret in the credential.',
	402: 'Your EazyReach wallet is too low for this call. Recharge it in the dashboard.',
	429: 'Too many requests. Wait a moment, or turn on Retry On Fail for this node.',
	503: 'EazyReach could not run this just now and did not charge for it. Try again in a moment.',
};

function readErrorBody(error: unknown): { body: ApiErrorBody; status?: number } {
	const e = error as {
		httpCode?: string | number;
		statusCode?: number;
		response?: { body?: unknown; data?: unknown; status?: number };
		cause?: { response?: { data?: unknown; status?: number } };
	};
	const raw = e.response?.body ?? e.response?.data ?? e.cause?.response?.data;
	const status = Number(e.httpCode ?? e.statusCode ?? e.response?.status ?? e.cause?.response?.status);

	let body: ApiErrorBody = {};
	if (raw && typeof raw === 'object') {
		body = raw as ApiErrorBody;
	} else if (typeof raw === 'string') {
		try {
			body = JSON.parse(raw) as ApiErrorBody;
		} catch {
			body = { message: raw.slice(0, 300) };
		}
	}
	return { body, status: Number.isFinite(status) ? status : undefined };
}

/**
 * One call to the EazyReach API. The credential signs in and renews the token;
 * this adds the address, the long timeout and readable errors.
 */
export async function eazyReachRequest(
	this: IExecuteFunctions,
	method: IHttpRequestMethods,
	path: string,
	options: RequestOptions = {},
	itemIndex = 0,
): Promise<IDataObject> {
	const credentials = await this.getCredentials(CREDENTIAL_NAME);
	const baseUrl = String(credentials.baseUrl ?? '').replace(/\/+$/, '');

	const request: IHttpRequestOptions = {
		method,
		url: `${baseUrl}${path}`,
		json: true,
		timeout: REQUEST_TIMEOUT_MS,
	};
	if (options.body !== undefined) request.body = options.body;
	if (options.qs && Object.keys(options.qs).length > 0) request.qs = options.qs;
	if (options.headers) request.headers = options.headers;

	// EazyReach answers an empty wallet with a 401 ("Zero Balance please recharge."). n8n reads
	// every 401 as an expired token: it would sign in again and repeat the call, for nothing.
	// So the first attempt reads the answer itself. Only a real 401 goes back through n8n,
	// which renews the token and retries once.
	try {
		const first = (await this.helpers.httpRequestWithAuthentication.call(this, CREDENTIAL_NAME, {
			...request,
			ignoreHttpStatusErrors: true,
			returnFullResponse: true,
		})) as { statusCode: number; body: unknown };

		if (first.statusCode < 400) return first.body as IDataObject;

		const failure = { statusCode: first.statusCode, response: { body: first.body } };
		if (first.statusCode !== 401 || isEmptyWallet(readErrorBody(failure).body)) {
			throw toApiError.call(this, failure, itemIndex);
		}

		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			CREDENTIAL_NAME,
			request,
		)) as IDataObject;
	} catch (error) {
		throw toApiError.call(this, error, itemIndex);
	}
}

function isEmptyWallet(body: ApiErrorBody): boolean {
	return /zero balance/i.test(body.message ?? '');
}

/** An EazyReach error as n8n shows it: EazyReach's own message, plus the next step when we know it. */
function toApiError(this: IExecuteFunctions, error: unknown, itemIndex: number): NodeApiError {
	if (error instanceof NodeApiError) return error;
	const { body, status } = readErrorBody(error);
	const hint = isEmptyWallet(body)
		? HINTS.zero_balance
		: ((body.code && HINTS[body.code]) ?? (status ? STATUS_HINTS[status] : undefined));
	return new NodeApiError(this.getNode(), error as JsonObject, {
		message: body.message ?? body.error ?? (error as Error).message,
		description: hint,
		httpCode: status !== undefined ? String(status) : undefined,
		itemIndex,
	});
}

/** Wraps API results as output items that point back at the input item. */
export function toItems(
	this: IExecuteFunctions,
	data: IDataObject | IDataObject[],
	itemIndex: number,
): INodeExecutionData[] {
	return this.helpers.constructExecutionMetaData(this.helpers.returnJsonArray(data), {
		itemData: { item: itemIndex },
	});
}

/** "a, b ,c" or ["a","b"] → ["a","b","c"], with blanks dropped. */
export function toList(value: unknown): string[] {
	const parts = Array.isArray(value) ? value : String(value ?? '').split(',');
	return parts.map((part) => String(part).trim()).filter((part) => part !== '');
}

/**
 * A DIN is 8 digits and keeps its leading zeros in EazyReach's own answers
 * ("00000001"), but the lookups take a number. Accepts both.
 */
export function parseDin(this: IExecuteFunctions, value: unknown, itemIndex: number): number {
	const text = String(value ?? '').trim();
	if (!/^\d{1,8}$/.test(text) || Number(text) === 0) {
		throw new NodeOperationError(
			this.getNode(),
			`"${text}" is not a valid DIN. A DIN is up to 8 digits, for example 00000001 or 1524450.`,
			{ itemIndex },
		);
	}
	return Number(text);
}

/** A CIN is 21 characters, for example U72900KA2015PTC000001. */
export function parseCin(this: IExecuteFunctions, value: unknown, itemIndex: number): string {
	const text = String(value ?? '')
		.trim()
		.toUpperCase();
	if (!/^[A-Z0-9]{21}$/.test(text)) {
		throw new NodeOperationError(
			this.getNode(),
			`"${text}" is not a valid CIN. A CIN has 21 letters and digits, for example U72900KA2015PTC000001.`,
			{ itemIndex },
		);
	}
	return text;
}

export function requireText(
	this: IExecuteFunctions,
	value: unknown,
	label: string,
	itemIndex: number,
): string {
	const text = String(value ?? '').trim();
	if (text === '') {
		throw new NodeOperationError(this.getNode(), `${label} is required`, { itemIndex });
	}
	return text;
}
