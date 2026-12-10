import type {
	IAuthenticateGeneric,
	ICredentialDataDecryptedObject,
	ICredentialTestRequest,
	ICredentialType,
	IHttpRequestHelper,
	INodeProperties,
} from 'n8n-workflow';

/**
 * EazyReach signs in with the Client ID and Client Secret that the dashboard
 * issues under "API & integrations". Those two are exchanged for a short-lived
 * bearer token (POST /b2b/createAuthToken); every other call sends that token.
 *
 * n8n runs `preAuthentication` whenever the stored token is empty or expired,
 * and again after a 401, so the token never needs to be copied by hand.
 */
export class EazyReachApi implements ICredentialType {
	name = 'eazyReachApi';

	displayName = 'EazyReach API';

	documentationUrl = 'https://docs.eazyreach.app/n8n';

	icon = {
		light: 'file:../nodes/EazyReach/eazyreach.svg',
		dark: 'file:../nodes/EazyReach/eazyreach.dark.svg',
	} as const;

	properties: INodeProperties[] = [
		{
			displayName: 'Client ID',
			name: 'clientId',
			type: 'string',
			default: '',
			required: true,
			description:
				'Shown under API and integrations, in the API keys tab of your EazyReach dashboard. API access must be switched on for your account.',
		},
		{
			displayName: 'Client Secret',
			name: 'clientSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Shown once when you create the key. Create a new key if you lost it.',
		},
		{
			displayName: 'API URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.superflow.run',
			required: true,
			description: 'Leave as it is unless EazyReach support gave you a different address',
		},
		{
			displayName: 'Access Token',
			name: 'accessToken',
			type: 'hidden',
			typeOptions: { expirable: true, password: true },
			default: '',
		},
	];

	async preAuthentication(this: IHttpRequestHelper, credentials: ICredentialDataDecryptedObject) {
		const baseUrl = String(credentials.baseUrl ?? '').replace(/\/+$/, '');

		const response = (await this.helpers.httpRequest({
			method: 'POST',
			url: `${baseUrl}/b2b/createAuthToken`,
			body: {
				clientId: String(credentials.clientId ?? '').trim(),
				clientSecret: String(credentials.clientSecret ?? '').trim(),
			},
			json: true,
			timeout: 30000,
		})) as { authToken?: string };

		if (!response.authToken) {
			throw new Error('EazyReach did not return an access token. Check the Client ID and Secret.');
		}

		return { accessToken: response.authToken };
	}

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.accessToken}}',
			},
		},
	};

	// A free call that needs API access and a valid token, and charges nothing.
	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/b2b/people-search/filters',
			method: 'GET',
		},
	};
}
