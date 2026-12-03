import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
} from 'n8n-workflow';

export const CREDENTIAL_TYPE = 'mailMergicApi';
const DEFAULT_BASE_URL = 'https://api.mailmergic.com/v1';

/** A call to the MailMergic API; the credential adds the X-API-KEY header. */
export async function mailMergicApiRequest(
	this: IExecuteFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
) {
	const credentials = await this.getCredentials<{ baseUrl?: string }>(CREDENTIAL_TYPE);
	const baseUrl = (credentials.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
	const options: IHttpRequestOptions = {
		method,
		url: `${baseUrl}${path}`,
		json: true,
		...(body ? { body } : {}),
	};
	return this.helpers.httpRequestWithAuthentication.call(this, CREDENTIAL_TYPE, options);
}

/** Path segment for a template ID, which the user may also type by hand. */
export const templatePath = (templateId: string) =>
	`/templates/${encodeURIComponent(templateId.trim())}`;
