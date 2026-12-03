import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
	type ResourceMapperValue,
} from 'n8n-workflow';
import { buildPlaceholders } from './shared/columns';
import { mailMergicApiRequest, templatePath } from './shared/transport';
import { getSenders, getTemplateColumns, searchTemplates } from './methods';

type MergeResponse = IDataObject & {
	mergeId?: string;
	file?: { filename?: string; url?: string; mimeType?: string };
	email?: { status?: string };
};

type GenerateOptions = {
	documentName?: string;
	formOutput?: string;
	outputFormat?: string;
	openPassword?: string;
	editPassword?: string;
	download?: boolean;
	binaryPropertyName?: string;
};

const generateOps = ['generate', 'generateAndEmail'];

export class MailMergic implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'MailMergic',
		name: 'mailMergic',
		icon: {
			light: 'file:../../icons/mailmergic.svg',
			dark: 'file:../../icons/mailmergic.dark.svg',
		},
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'PDF mail merge: fill in your PDF, Word or Excel templates with data and email the finished documents',
		defaults: {
			name: 'MailMergic',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'mailMergicApi',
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
					{ name: 'Document', value: 'document' },
					{ name: 'Template', value: 'template' },
				],
				default: 'document',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['document'] } },
				options: [
					{
						name: 'Generate',
						value: 'generate',
						description: 'Fill in a template with one record and get the finished file',
						action: 'Generate a document',
					},
					{
						name: 'Generate and Email',
						value: 'generateAndEmail',
						description: 'Fill in a template with one record and email the file as an attachment',
						action: 'Generate and email a document',
					},
				],
				default: 'generate',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['template'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'Get the templates in your account',
						action: 'Get many templates',
					},
				],
				default: 'getAll',
			},

			// ---- Document: Generate / Generate and Email
			{
				displayName: 'Template',
				name: 'templateId',
				type: 'resourceLocator',
				default: { mode: 'list', value: '' },
				required: true,
				description:
					'The MailMergic template to fill in. Templates are created in the MailMergic app.',
				displayOptions: { show: { resource: ['document'], operation: generateOps } },
				modes: [
					{
						displayName: 'From List',
						name: 'list',
						type: 'list',
						typeOptions: { searchListMethod: 'searchTemplates', searchable: true },
					},
					{
						displayName: 'ID',
						name: 'id',
						type: 'string',
						placeholder: 'e.g. Q2x9Vb7Lm4Kd8Rt1Yz3W',
					},
				],
			},
			{
				displayName: 'Columns',
				name: 'columns',
				type: 'resourceMapper',
				noDataExpression: true,
				default: { mappingMode: 'defineBelow', value: null },
				required: true,
				typeOptions: {
					loadOptionsDependsOn: ['templateId.value'],
					resourceMapper: {
						resourceMapperMethod: 'getTemplateColumns',
						mode: 'add',
						fieldWords: { singular: 'column', plural: 'columns' },
						addAllFields: true,
						supportAutoMap: true,
						multiKeyMatch: false,
					},
				},
				displayOptions: { show: { resource: ['document'], operation: generateOps } },
			},

			// ---- email fields
			{
				displayName: 'From Email Name or ID',
				name: 'senderEmail',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getSenders' },
				default: '',
				required: true,
				description:
					'A verified sender of your MailMergic account. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				displayOptions: { show: { resource: ['document'], operation: ['generateAndEmail'] } },
			},
			{
				displayName: 'To',
				name: 'to',
				type: 'string',
				placeholder: 'name@email.com',
				default: '',
				required: true,
				description: "The recipient's email address",
				displayOptions: { show: { resource: ['document'], operation: ['generateAndEmail'] } },
			},
			{
				displayName: 'Subject',
				name: 'subject',
				type: 'string',
				default: '',
				required: true,
				displayOptions: { show: { resource: ['document'], operation: ['generateAndEmail'] } },
			},
			{
				displayName: 'Message',
				name: 'message',
				type: 'string',
				typeOptions: { rows: 5 },
				default: '',
				required: true,
				description: 'The email body, as plain text or HTML',
				displayOptions: { show: { resource: ['document'], operation: ['generateAndEmail'] } },
			},
			{
				displayName: 'Email Options',
				name: 'emailOptions',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { resource: ['document'], operation: ['generateAndEmail'] } },
				options: [
					{
						displayName: 'BCC',
						name: 'bcc',
						type: 'string',
						placeholder: 'name@email.com',
						default: '',
						description: 'One email address to blind-copy',
					},
					{
						displayName: 'CC',
						name: 'cc',
						type: 'string',
						placeholder: 'name@email.com',
						default: '',
						description: 'One email address to copy',
					},
					{
						displayName: 'From Name',
						name: 'senderName',
						type: 'string',
						default: '',
						description: "The name recipients see. Leave empty to show the sender's email address.",
					},
				],
			},

			// ---- document options
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { resource: ['document'], operation: generateOps } },
				options: [
					{
						displayName: 'Document Name',
						name: 'documentName',
						type: 'string',
						default: '',
						description:
							"File name of the generated document, without an extension. Leave empty to use the template's setting.",
					},
					{
						displayName: 'Download File',
						name: 'download',
						type: 'boolean',
						default: true,
						description: 'Whether to download the finished file into the output as binary data',
					},
					{
						displayName: 'Edit Password',
						name: 'editPassword',
						type: 'string',
						typeOptions: { password: true },
						default: '',
						description: 'Password needed to edit the generated PDF',
					},
					{
						displayName: 'Form Fields (PDF Templates)',
						name: 'formOutput',
						type: 'options',
						options: [
							{ name: 'Keep Editable', value: 'keep' },
							{ name: 'Flatten', value: 'flatten' },
						],
						default: 'keep',
						description:
							"Whether the PDF's form fields stay editable. Leave unset to use the template's setting.",
					},
					{
						displayName: 'Open Password',
						name: 'openPassword',
						type: 'string',
						typeOptions: { password: true },
						default: '',
						description: 'Password needed to open the generated PDF',
					},
					{
						displayName: 'Output Format (Word Templates)',
						name: 'outputFormat',
						type: 'options',
						options: [
							{ name: 'PDF', value: 'pdf' },
							{ name: 'Word (DOCX)', value: 'docx' },
						],
						default: 'pdf',
						description:
							"File type of the generated document. Leave unset to use the template's setting.",
					},
					{
						displayName: 'Put Output File in Field',
						name: 'binaryPropertyName',
						type: 'string',
						default: 'data',
						description: 'The name of the output binary field for the downloaded file',
					},
				],
			},

			// ---- Template: Get Many
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				description: 'Whether to return all results or only up to a given limit',
				displayOptions: { show: { resource: ['template'], operation: ['getAll'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: {
					show: { resource: ['template'], operation: ['getAll'], returnAll: [false] },
				},
			},
		],
	};

	methods = {
		listSearch: { searchTemplates },
		loadOptions: { getSenders },
		resourceMapping: { getTemplateColumns },
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;

				if (resource === 'template' && operation === 'getAll') {
					const templates = (await mailMergicApiRequest.call(
						this,
						'GET',
						'/templates',
					)) as IDataObject[];
					const returnAll = this.getNodeParameter('returnAll', i) as boolean;
					const limit = returnAll ? Infinity : (this.getNodeParameter('limit', i) as number);
					for (const t of (Array.isArray(templates) ? templates : []).slice(0, limit)) {
						returnData.push({
							json: { id: t.id, name: t.name, templateType: t.templateType },
							pairedItem: { item: i },
						});
					}
					continue;
				}

				if (resource !== 'document' || !generateOps.includes(operation)) {
					throw new NodeOperationError(
						this.getNode(),
						`Unsupported operation ${resource}:${operation}`,
						{
							itemIndex: i,
						},
					);
				}

				const templateId = this.getNodeParameter('templateId', i, '', {
					extractValue: true,
				}) as string;
				const columns = this.getNodeParameter('columns', i) as ResourceMapperValue;
				const options = this.getNodeParameter('options', i, {}) as GenerateOptions;

				const auto = columns.mappingMode === 'autoMapInputData';
				const known = (columns.schema ?? []).map((field) => field.id);
				const placeholders = auto
					? buildPlaceholders(items[i].json, known.length ? known : undefined)
					: buildPlaceholders((columns.value ?? {}) as IDataObject);
				if (!placeholders.length) {
					throw new NodeOperationError(
						this.getNode(),
						'No column values to fill in. Map at least one column of the template.',
						{ itemIndex: i },
					);
				}

				const body: IDataObject = { placeholders };
				if (options.formOutput) body.formOutput = options.formOutput;
				if (options.outputFormat) body.outputFormat = options.outputFormat;
				if (options.documentName) body.customDocumentName = options.documentName;
				if (options.openPassword || options.editPassword) {
					body.passwordProtection = {
						read: options.openPassword ?? '',
						modify: options.editPassword ?? '',
					};
				}
				if (operation === 'generateAndEmail') {
					const emailOptions = this.getNodeParameter('emailOptions', i, {}) as {
						cc?: string;
						bcc?: string;
						senderName?: string;
					};
					const from: IDataObject = { email: this.getNodeParameter('senderEmail', i) as string };
					if (emailOptions.senderName) from.name = emailOptions.senderName;
					body.email = {
						isEnabled: true,
						to: this.getNodeParameter('to', i) as string,
						cc: emailOptions.cc ?? '',
						bcc: emailOptions.bcc ?? '',
						from,
						subject: this.getNodeParameter('subject', i) as string,
						content: this.getNodeParameter('message', i) as string,
					};
				}

				const merge = (await mailMergicApiRequest.call(
					this,
					'POST',
					`${templatePath(templateId)}/merges`,
					body,
				)) as MergeResponse;

				const item: INodeExecutionData = { json: merge, pairedItem: { item: i } };
				if (options.download !== false && merge.file?.url) {
					// Plain request on purpose: the file host must not receive the API key.
					const data = (await this.helpers.httpRequest({
						method: 'GET',
						url: merge.file.url,
						encoding: 'arraybuffer',
						json: false,
					})) as ArrayBuffer;
					const binary = await this.helpers.prepareBinaryData(
						Buffer.from(data),
						merge.file.filename,
						merge.file.mimeType,
					);
					item.binary = { [options.binaryPropertyName || 'data']: binary };
				}
				returnData.push(item);
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				// Our own validation errors stay operation errors; everything else
				// came from an API call.
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
