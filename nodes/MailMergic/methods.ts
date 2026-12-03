import type {
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodePropertyOptions,
	ResourceMapperFields,
} from 'n8n-workflow';
import { placeholderColumns, type TemplatePlaceholder } from './shared/columns';
import { mailMergicApiRequest, templatePath } from './shared/transport';

type Template = { id: string; name?: string; templateType?: string };
type Sender = { id: string; email: string; isVerified?: boolean };

export async function searchTemplates(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const templates = (await mailMergicApiRequest.call(this, 'GET', '/templates')) as Template[];
	const needle = (filter ?? '').toLowerCase();
	const results = (Array.isArray(templates) ? templates : [])
		.filter((t) => !needle || (t.name ?? '').toLowerCase().includes(needle))
		.map((t) => ({ name: t.name || t.id, value: t.id }));
	return { results };
}

export async function getSenders(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const senders = (await mailMergicApiRequest.call(this, 'GET', '/senders')) as Sender[];
	return (Array.isArray(senders) ? senders : []).map((s) => ({ name: s.email, value: s.email }));
}

export async function getTemplateColumns(
	this: ILoadOptionsFunctions,
): Promise<ResourceMapperFields> {
	const templateId = this.getCurrentNodeParameter('templateId', { extractValue: true }) as string;
	if (!templateId) return { fields: [] };
	const response = (await mailMergicApiRequest.call(
		this,
		'GET',
		`${templatePath(templateId)}/placeholders`,
	)) as { placeholders?: TemplatePlaceholder[] };
	return {
		fields: placeholderColumns(response.placeholders).map((column) => ({
			id: column,
			displayName: column,
			required: false,
			defaultMatch: false,
			canBeUsedToMatch: false,
			display: true,
			type: 'string',
		})),
	};
}
