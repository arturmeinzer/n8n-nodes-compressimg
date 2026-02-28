# n8n-nodes-compressimg

This is an n8n community node that lets you compress images using the [CompressIMG](https://compressimg.app) API.

CompressIMG uses smart compression to reduce image file sizes while maintaining quality.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

## Credentials

You need a CompressIMG API key. Sign up at [compressimg.app](https://compressimg.app), then generate your API key in the [dashboard](https://compressimg.app/en/dashboard). See the [API documentation](https://compressimg.app/en/api-docs) for details.

Add the API key in n8n under **Credentials > CompressIMG API**.

## Operations

### Compress Image

Compress an image from a binary input.

**Parameters:**

- **Quality** — Compression quality from 1 to 100 (default: 60). Lower = smaller file, higher = better quality.

**Options:**

- **Output Format** — Auto (keep original), PNG, JPEG, or WebP
- **Remove Metadata** — Strip EXIF data from the output (default: enabled)
- **Output Binary Field** — Name of the binary property for the result (default: `data`)

## Compatibility

Tested with n8n version 1.0+.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
- [CompressIMG API documentation](https://compressimg.app/en/api-docs)
