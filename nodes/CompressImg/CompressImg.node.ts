import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IHttpRequestOptions,
} from 'n8n-workflow';

import { NodeOperationError } from 'n8n-workflow';
import FormData from 'form-data';

export class CompressImg implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'CompressIMG',
		name: 'compressImg',
		icon: 'file:compressimg.png',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["qualityPreset"] === "custom" ? "Quality " + $parameter["customQuality"] + "%" : {"40":"Very Small Size","60":"Small Size","80":"Web Optimized","90":"High Quality"}[$parameter["qualityPreset"]]}}',
		description: 'Compress images using the CompressIMG API',
		defaults: {
			name: 'CompressIMG',
		},
		inputs: ['main'],
		outputs: ['main'],
		usableAsTool: true,
		credentials: [
			{
				name: 'compressImgApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Input Binary Field',
				name: 'binaryPropertyName',
				type: 'string',
				default: 'data',
				required: true,
				description: 'Name of the binary property containing the image to compress',
			},
			{
				displayName: 'Quality',
				name: 'qualityPreset',
				type: 'options',
				options: [
					{ name: 'Very Small Size (40%)', value: '40' },
					{ name: 'Small Size (60%)', value: '60' },
					{ name: 'Web Optimized (80%)', value: '80' },
					{ name: 'High Quality (90%)', value: '90' },
					{ name: 'Custom', value: 'custom' },
				],
				default: '60',
				required: true,
				description: 'Compression quality preset. Lower = smaller file, higher = better quality.',
			},
			{
				displayName: 'Custom Quality',
				name: 'customQuality',
				type: 'number',
				default: 60,
				required: true,
				description: 'Compression quality (1-100). Lower = smaller file, higher = better quality.',
				typeOptions: {
					minValue: 1,
					maxValue: 100,
				},
				displayOptions: {
					show: {
						qualityPreset: ['custom'],
					},
				},
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Output Format',
						name: 'outputFormat',
						type: 'options',
						options: [
							{ name: 'Auto (Keep Original)', value: 'auto' },
							{ name: 'PNG', value: 'png' },
							{ name: 'JPEG', value: 'jpg' },
							{ name: 'WebP', value: 'webp' },
						],
						default: 'auto',
						description: 'Format of the output image. Auto keeps the original format.',
					},
					{
						displayName: 'Remove Metadata',
						name: 'removeMetadata',
						type: 'boolean',
						default: true,
						description: 'Whether to strip EXIF and other metadata from the output image',
					},
					{
						displayName: 'Output Binary Field',
						name: 'outputBinaryPropertyName',
						type: 'string',
						default: 'data',
						description: 'Name of the binary property to store the compressed image',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i) as string;
				const qualityPreset = this.getNodeParameter('qualityPreset', i) as string;
				const quality =
					qualityPreset === 'custom'
						? (this.getNodeParameter('customQuality', i) as number)
						: Number(qualityPreset);
				const options = this.getNodeParameter('options', i) as IDataObject;

				const binaryData = this.helpers.assertBinaryData(i, binaryPropertyName);
				const binaryBuffer = await this.helpers.getBinaryDataBuffer(i, binaryPropertyName);

				const fileName = binaryData.fileName || 'image.png';
				const mimeType = binaryData.mimeType || 'image/png';

				const credentials = await this.getCredentials('compressImgApi');
				const apiKey = credentials.apiKey as string;

				const form = new FormData();
				form.append('image', binaryBuffer, { filename: fileName, contentType: mimeType });
				form.append('quality', String(quality));

				if (options.outputFormat && options.outputFormat !== 'auto') {
					form.append('outputFormat', options.outputFormat as string);
				}
				if (options.removeMetadata !== undefined) {
					form.append('removeMetadata', (options.removeMetadata as boolean) ? '1' : '0');
				}

				const requestOptions: IHttpRequestOptions = {
					method: 'POST',
					url: 'https://compressimg.app/api/v1/compress',
					headers: {
						Authorization: `Bearer ${apiKey}`,
					},
					body: form,
				};

				const response = (await this.helpers.httpRequest(requestOptions)) as {
					original: {
						size: number;
						width: number;
						height: number;
						mimeType: string;
						fileExt: string;
					};
					result: {
						size: number;
						width: number;
						height: number;
						mimeType: string;
						fileExt: string;
						url: string;
					};
				};

				// Download the compressed image from the signed URL
				const downloadOptions: IHttpRequestOptions = {
					method: 'GET',
					url: response.result.url,
					encoding: 'arraybuffer',
				};

				const imageArrayBuffer = await this.helpers.httpRequest(downloadOptions);
				const imageBuffer = Buffer.from(imageArrayBuffer as ArrayBuffer);

				const outputBinaryPropertyName =
					(options.outputBinaryPropertyName as string) || 'data';
				const baseName = fileName.replace(/\.[^.]+$/, '');
				const outputFileName = `${baseName}_compressed.${response.result.fileExt}`;

				const binaryOutput = await this.helpers.prepareBinaryData(
					imageBuffer,
					outputFileName,
					response.result.mimeType,
				);

				returnData.push({
					json: {
						original: response.original,
						result: {
							size: response.result.size,
							width: response.result.width,
							height: response.result.height,
							mimeType: response.result.mimeType,
							fileExt: response.result.fileExt,
						},
					},
					binary: {
						[outputBinaryPropertyName]: binaryOutput,
					},
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: (error as Error).message,
						},
						pairedItem: { item: i },
					});
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, {
					itemIndex: i,
				});
			}
		}

		return [returnData];
	}
}
