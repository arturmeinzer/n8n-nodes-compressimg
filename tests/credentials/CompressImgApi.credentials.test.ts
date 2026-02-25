import { CompressImgApi } from '../../credentials/CompressImgApi.credentials';

describe('CompressImgApi Credentials', () => {
	const creds = new CompressImgApi();

	it('should have correct name and display name', () => {
		expect(creds.name).toBe('compressImgApi');
		expect(creds.displayName).toBe('CompressIMG API');
	});

	it('should point to the correct documentation URL', () => {
		expect(creds.documentationUrl).toBe('https://compressimg.app/en/api-docs');
	});

	it('should define an apiKey property', () => {
		expect(creds.properties).toHaveLength(1);

		const apiKeyProp = creds.properties[0];
		expect(apiKeyProp.name).toBe('apiKey');
		expect(apiKeyProp.type).toBe('string');
		expect(apiKeyProp.typeOptions).toEqual({ password: true });
		expect(apiKeyProp.required).toBe(true);
	});

	it('should authenticate with Bearer token', () => {
		expect(creds.authenticate).toEqual({
			type: 'generic',
			properties: {
				headers: {
					Authorization: '=Bearer {{$credentials.apiKey}}',
				},
			},
		});
	});
});
