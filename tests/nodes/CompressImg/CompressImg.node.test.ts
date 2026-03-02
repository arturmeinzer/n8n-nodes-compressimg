import type {
	IBinaryData,
	ICredentialDataDecryptedObject,
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import FormData from 'form-data';
import { CompressImg } from '../../../nodes/CompressImg/CompressImg.node';

function getFormBodyStr(call: IHttpRequestOptions): string {
	return (call.body as FormData).getBuffer().toString('utf8');
}

// --- Shared test data ---

const FAKE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const API_RESPONSE = {
	original: {
		size: 384000,
		width: 1920,
		height: 1080,
		mimeType: 'image/jpeg',
		fileExt: 'jpg',
	},
	result: {
		size: 128000,
		width: 1920,
		height: 1080,
		mimeType: 'image/jpeg',
		fileExt: 'jpg',
		url: 'https://s3.example.com/compressed.jpg?signed=1',
	},
};

const DOWNLOADED_IMAGE = Buffer.from('fake-compressed-image-data');

const MOCK_BINARY_OUTPUT: IBinaryData = {
	data: 'base64data',
	mimeType: 'image/jpeg',
	fileName: 'photo_compressed.jpg',
};

// --- Mock factory ---

interface MockParams {
	qualityPreset?: string;
	customQuality?: number;
	binaryPropertyName?: string;
	options?: IDataObject;
}

interface MockOptions {
	params?: MockParams;
	continueOnFail?: boolean;
	items?: INodeExecutionData[];
	httpRequestFail?: boolean;
	assertBinaryDataFail?: boolean;
	binaryFileName?: string | undefined;
	binaryMimeType?: string | undefined;
}

function createMockExecuteFunctions(opts: MockOptions = {}): IExecuteFunctions {
	const {
		params = {},
		continueOnFail = false,
		items = [{ json: {}, binary: { data: { data: '', mimeType: 'image/jpeg', fileName: 'photo.jpg' } } }],
		httpRequestFail = false,
		assertBinaryDataFail = false,
	} = opts;

	const hasBinaryFileName = 'binaryFileName' in opts;
	const hasBinaryMimeType = 'binaryMimeType' in opts;

	const defaults: MockParams = {
		binaryPropertyName: 'data',
		qualityPreset: '60',
		customQuality: 60,
		options: {},
		...params,
	};

	const httpRequestCalls: IHttpRequestOptions[] = [];

	const mock = {
		getInputData: jest.fn(() => items),

		getNodeParameter: jest.fn((name: string, _i: number) => {
			return (defaults as Record<string, unknown>)[name];
		}),

		getCredentials: jest.fn(async (_name: string): Promise<ICredentialDataDecryptedObject> => ({
			apiKey: 'test-api-key-123',
		})),

		getNode: jest.fn(() => ({ name: 'CompressIMG' })),

		continueOnFail: jest.fn(() => continueOnFail),

		helpers: {
			assertBinaryData: jest.fn((_i: number, _name: string) => {
				if (assertBinaryDataFail) {
					throw new Error('No binary data found');
				}
				const result: Record<string, unknown> = {
					data: FAKE_PNG.toString('base64'),
				};
				if (hasBinaryMimeType) {
					result.mimeType = opts.binaryMimeType;
				} else {
					result.mimeType = 'image/jpeg';
				}
				if (hasBinaryFileName) {
					result.fileName = opts.binaryFileName;
				} else {
					result.fileName = 'photo.jpg';
				}
				return result;
			}),

			getBinaryDataBuffer: jest.fn(async () => FAKE_PNG),

			httpRequest: jest.fn(async (options: IHttpRequestOptions) => {
				httpRequestCalls.push(options);

				if (httpRequestFail) {
					throw new Error('API request failed');
				}

				// First call = API compress, second call = image download
				if (httpRequestCalls.length % 2 === 1) {
					return API_RESPONSE;
				}
				return DOWNLOADED_IMAGE;
			}),

			prepareBinaryData: jest.fn(async () => MOCK_BINARY_OUTPUT),
		},

		// Expose for assertions
		_httpRequestCalls: httpRequestCalls,
	};

	return mock as unknown as IExecuteFunctions;
}

// --- Tests ---

describe('CompressImg Node', () => {
	const node = new CompressImg();

	describe('description', () => {
		it('should have correct basic metadata', () => {
			expect(node.description.name).toBe('compressImg');
			expect(node.description.displayName).toBe('CompressIMG');
			expect(node.description.version).toBe(1);
			expect(node.description.group).toContain('transform');
		});

		it('should have dynamic subtitle for preset mode', () => {
			expect(node.description.subtitle).toContain('$parameter["qualityPreset"]');
			expect(node.description.subtitle).toContain('Very Small Size');
			expect(node.description.subtitle).toContain('Small Size');
			expect(node.description.subtitle).toContain('Web Optimized');
			expect(node.description.subtitle).toContain('High Quality');
		});

		it('should have dynamic subtitle for custom mode', () => {
			expect(node.description.subtitle).toContain('custom');
			expect(node.description.subtitle).toContain('Quality ');
			expect(node.description.subtitle).toContain('$parameter["customQuality"]');
		});

		it('should require compressImgApi credentials', () => {
			expect(node.description.credentials).toEqual([
				{ name: 'compressImgApi', required: true },
			]);
		});

		it('should have main inputs and outputs', () => {
			expect(node.description.inputs).toEqual(['main']);
			expect(node.description.outputs).toEqual(['main']);
		});

		it('should be usable as a tool', () => {
			expect(node.description.usableAsTool).toBe(true);
		});

		it('should define all expected properties', () => {
			const propNames = node.description.properties.map((p) => p.name);
			expect(propNames).toContain('binaryPropertyName');
			expect(propNames).toContain('qualityPreset');
			expect(propNames).toContain('customQuality');
			expect(propNames).toContain('options');
		});

		it('should have quality presets with correct values', () => {
			const presetProp = node.description.properties.find((p) => p.name === 'qualityPreset');
			expect(presetProp?.type).toBe('options');
			expect(presetProp?.default).toBe('60');
			const values = (presetProp?.options as Array<{ value: string }>).map((o) => o.value);
			expect(values).toEqual(['40', '60', '80', '90', 'custom']);
		});

		it('should have custom quality range 1-100 visible only for custom preset', () => {
			const customProp = node.description.properties.find((p) => p.name === 'customQuality');
			expect(customProp?.typeOptions?.minValue).toBe(1);
			expect(customProp?.typeOptions?.maxValue).toBe(100);
			expect(customProp?.default).toBe(60);
			expect(customProp?.displayOptions?.show).toEqual({ qualityPreset: ['custom'] });
		});
	});

	describe('execute', () => {
		it('should compress with default quality (60)', async () => {
			const mock = createMockExecuteFunctions({
				params: { qualityPreset: '60' },
			});

			const result = await node.execute.call(mock);

			expect(result).toHaveLength(1);
			expect(result[0]).toHaveLength(1);

			const item = result[0][0];

			// Verify JSON output
			expect(item.json).toEqual({
				original: API_RESPONSE.original,
				result: {
					size: API_RESPONSE.result.size,
					width: API_RESPONSE.result.width,
					height: API_RESPONSE.result.height,
					mimeType: API_RESPONSE.result.mimeType,
					fileExt: API_RESPONSE.result.fileExt,
				},
			});

			// Verify binary output
			expect(item.binary?.data).toEqual(MOCK_BINARY_OUTPUT);

			// Verify pairedItem
			expect(item.pairedItem).toEqual({ item: 0 });

			// Verify API call
			const calls = (mock as unknown as { _httpRequestCalls: IHttpRequestOptions[] })._httpRequestCalls;
			expect(calls).toHaveLength(2);

			const apiCall = calls[0];
			expect(apiCall.method).toBe('POST');
			expect(apiCall.url).toBe('https://compressimg.app/api/v1/compress');
			expect(apiCall.headers?.Authorization).toBe('Bearer test-api-key-123');

			// Verify multipart body contains quality=60
			const bodyStr = getFormBodyStr(apiCall);
			expect(bodyStr).toContain('name="image"');
			expect(bodyStr).toContain('name="quality"');
			expect(bodyStr).toContain('\r\n60\r\n');

			// Verify download call
			const downloadCall = calls[1];
			expect(downloadCall.method).toBe('GET');
			expect(downloadCall.url).toBe(API_RESPONSE.result.url);
			expect(downloadCall.encoding).toBe('arraybuffer');
		});

		it('should compress with preset quality (90 - High Quality)', async () => {
			const mock = createMockExecuteFunctions({
				params: { qualityPreset: '90' },
			});

			await node.execute.call(mock);

			const calls = (mock as unknown as { _httpRequestCalls: IHttpRequestOptions[] })._httpRequestCalls;
			const bodyStr = getFormBodyStr(calls[0]);
			expect(bodyStr).toContain('name="quality"');
			expect(bodyStr).toContain('\r\n90\r\n');
		});

		it('should compress with custom quality value', async () => {
			const mock = createMockExecuteFunctions({
				params: { qualityPreset: 'custom', customQuality: 75 },
			});

			await node.execute.call(mock);

			const calls = (mock as unknown as { _httpRequestCalls: IHttpRequestOptions[] })._httpRequestCalls;
			const bodyStr = getFormBodyStr(calls[0]);
			expect(bodyStr).toContain('name="quality"');
			expect(bodyStr).toContain('\r\n75\r\n');
		});

		it('should send outputFormat=webp when convertToWebp is true', async () => {
			const mock = createMockExecuteFunctions({
				params: {
					qualityPreset: '60',
					options: { convertToWebp: true },
				},
			});

			await node.execute.call(mock);

			const calls = (mock as unknown as { _httpRequestCalls: IHttpRequestOptions[] })._httpRequestCalls;
			const bodyStr = getFormBodyStr(calls[0]);
			expect(bodyStr).toContain('name="outputFormat"');
			expect(bodyStr).toContain('\r\nwebp\r\n');
		});

		it('should not send outputFormat when convertToWebp is false', async () => {
			const mock = createMockExecuteFunctions({
				params: {
					qualityPreset: '60',
					options: { convertToWebp: false },
				},
			});

			await node.execute.call(mock);

			const calls = (mock as unknown as { _httpRequestCalls: IHttpRequestOptions[] })._httpRequestCalls;
			const bodyStr = getFormBodyStr(calls[0]);
			expect(bodyStr).not.toContain('name="outputFormat"');
		});

		it('should send removeMetadata=1 when true', async () => {
			const mock = createMockExecuteFunctions({
				params: {
					qualityPreset: '60',
					options: { removeMetadata: true },
				},
			});

			await node.execute.call(mock);

			const calls = (mock as unknown as { _httpRequestCalls: IHttpRequestOptions[] })._httpRequestCalls;
			const bodyStr = getFormBodyStr(calls[0]);
			expect(bodyStr).toContain('name="removeMetadata"');
			expect(bodyStr).toContain('\r\n1\r\n');
		});

		it('should send removeMetadata=0 when false', async () => {
			const mock = createMockExecuteFunctions({
				params: {
					qualityPreset: '60',
					options: { removeMetadata: false },
				},
			});

			await node.execute.call(mock);

			const calls = (mock as unknown as { _httpRequestCalls: IHttpRequestOptions[] })._httpRequestCalls;
			const bodyStr = getFormBodyStr(calls[0]);
			expect(bodyStr).toContain('name="removeMetadata"');
			expect(bodyStr).toContain('\r\n0\r\n');
		});

		it('should use custom output binary field name', async () => {
			const mock = createMockExecuteFunctions({
				params: {
					qualityPreset: '60',
					options: { outputBinaryPropertyName: 'compressedImage' },
				},
			});

			const result = await node.execute.call(mock);
			const item = result[0][0];

			expect(item.binary?.compressedImage).toEqual(MOCK_BINARY_OUTPUT);
			expect(item.binary?.data).toBeUndefined();
		});

		it('should use default fileName when binary data has none', async () => {
			const mock = createMockExecuteFunctions({
				params: { qualityPreset: '60' },
				binaryFileName: undefined,
			});

			await node.execute.call(mock);

			const calls = (mock as unknown as { _httpRequestCalls: IHttpRequestOptions[] })._httpRequestCalls;
			const bodyStr = getFormBodyStr(calls[0]);
			expect(bodyStr).toContain('filename="image.png"');

			expect(mock.helpers.prepareBinaryData).toHaveBeenCalledWith(
				expect.any(Buffer),
				'image_compressed.jpg',
				'image/jpeg',
			);
		});

		it('should use default mimeType when binary data has none', async () => {
			const mock = createMockExecuteFunctions({
				params: { qualityPreset: '60' },
				binaryMimeType: undefined,
			});

			await node.execute.call(mock);

			const calls = (mock as unknown as { _httpRequestCalls: IHttpRequestOptions[] })._httpRequestCalls;
			const bodyStr = getFormBodyStr(calls[0]);
			expect(bodyStr).toContain('Content-Type: image/png');
		});

		it('should generate correct output filename', async () => {
			const mock = createMockExecuteFunctions({
				params: { qualityPreset: '60' },
			});

			await node.execute.call(mock);

			expect(mock.helpers.prepareBinaryData).toHaveBeenCalledWith(
				expect.any(Buffer),
				'photo_compressed.jpg',
				'image/jpeg',
			);
		});

		it('should process multiple items with correct pairedItem', async () => {
			const items: INodeExecutionData[] = [
				{ json: {}, binary: { data: { data: '', mimeType: 'image/jpeg', fileName: 'a.jpg' } } },
				{ json: {}, binary: { data: { data: '', mimeType: 'image/jpeg', fileName: 'b.jpg' } } },
			];

			const mock = createMockExecuteFunctions({
				params: { qualityPreset: '60' },
				items,
			});

			const result = await node.execute.call(mock);

			expect(result[0]).toHaveLength(2);
			expect(result[0][0].pairedItem).toEqual({ item: 0 });
			expect(result[0][1].pairedItem).toEqual({ item: 1 });
		});

		describe('error handling', () => {
			it('should return error JSON when continueOnFail is true', async () => {
				const mock = createMockExecuteFunctions({
					continueOnFail: true,
					httpRequestFail: true,
				});

				const result = await node.execute.call(mock);

				expect(result[0]).toHaveLength(1);
				expect(result[0][0].json).toEqual({
					error: 'API request failed',
				});
				expect(result[0][0].pairedItem).toEqual({ item: 0 });
			});

			it('should throw NodeOperationError when continueOnFail is false', async () => {
				const mock = createMockExecuteFunctions({
					continueOnFail: false,
					httpRequestFail: true,
				});

				await expect(node.execute.call(mock)).rejects.toThrow(NodeOperationError);
			});

			it('should handle missing binary data with continueOnFail', async () => {
				const mock = createMockExecuteFunctions({
					continueOnFail: true,
					assertBinaryDataFail: true,
				});

				const result = await node.execute.call(mock);

				expect(result[0]).toHaveLength(1);
				expect(result[0][0].json).toEqual({
					error: 'No binary data found',
				});
			});
		});
	});
});
