import { S3Client, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3';
import type { S3ClientConfig } from '@aws-sdk/client-s3';
import { fromIni } from '@aws-sdk/credential-provider-ini';

export interface AwsClientConfig {
  region: string;
  profile?: string;
}

export class AwsManager {
  private clients = new Map<string, S3Client>();

  private getClientKey(config: AwsClientConfig): string {
    return `${config.region}:${config.profile ?? 'default'}`;
  }

  private createClient(config: AwsClientConfig): S3Client {
    const clientConfig: S3ClientConfig = {
      region: config.region
    };

    if (config.profile) {
      clientConfig.credentials = fromIni({ profile: config.profile });
    }

    return new S3Client(clientConfig);
  }

  private getClient(config: AwsClientConfig): S3Client {
    const key = this.getClientKey(config);
    if (this.clients.has(key)) {
      return this.clients.get(key)!;
    }

    const client = this.createClient(config);
    this.clients.set(key, client);
    return client;
  }

  async listObjects(params: {
    bucket: string;
    prefix?: string;
    config: AwsClientConfig;
  }): Promise<string[]> {
    const client = this.getClient(params.config);
    const keys: string[] = [];

    let continuationToken: string | undefined;
    do {
      const command = new ListObjectsV2Command({
        Bucket: params.bucket,
        Prefix: params.prefix,
        ContinuationToken: continuationToken
      });

      const response = await client.send(command);
      if (response.Contents) {
        for (const item of response.Contents) {
          if (item.Key) {
            keys.push(item.Key);
          }
        }
      }
      continuationToken = response.IsTruncated ? response.NextContinuationToken : undefined;
    } while (continuationToken);

    return keys;
  }

  async getObjectBody(params: {
    bucket: string;
    key: string;
    config: AwsClientConfig;
  }): Promise<string | null> {
    const client = this.getClient(params.config);
    const command = new GetObjectCommand({
      Bucket: params.bucket,
      Key: params.key
    });

    const response = await client.send(command);

    if (!response.Body) {
      return null;
    }

    // Node >= 18 supports transformToString()
    return await response.Body.transformToString('utf-8');
  }
}

export const awsManager = new AwsManager();
