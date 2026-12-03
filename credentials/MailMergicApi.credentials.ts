import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class MailMergicApi implements ICredentialType {
	name = 'mailMergicApi';

	displayName = 'MailMergic API';

	icon: Icon = { light: 'file:../icons/mailmergic.svg', dark: 'file:../icons/mailmergic.dark.svg' };

	documentationUrl = 'https://mailmergic.com/faq/api-and-integrations';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'In MailMergic, click the person icon at the top right, then API, then Create API key. API access is part of the Pro and Enterprise plans.',
		},
		{
			displayName: 'API URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.mailmergic.com/v1',
			description: 'Leave this as it is unless MailMergic support gives you another address',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-KEY': '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/apiKeys/validate',
			method: 'GET',
		},
	};
}
