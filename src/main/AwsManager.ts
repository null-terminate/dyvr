// simple-aws-validator.ts
import {
  STSClient,
  AssumeRoleCommand,
  GetCallerIdentityCommand,
  Credentials as StsCredentials,
} from "@aws-sdk/client-sts";
import {
  S3Client,
  HeadBucketCommand,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { AwsValidationResult } from "@/types";
import {
  CognitoIdentityClient,
} from "@aws-sdk/client-cognito-identity";
import { fromCognitoIdentityPool } from "@aws-sdk/credential-provider-cognito-identity";

type BasicCreds = {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
  expiration: Date;
};

export class AwsManager {
  private s3BucketArn = "";
  private roleArn = "";
  private identityPoolArn = ""; // arn:aws:cognito-identity:REGION:ACCOUNT:identitypool/REGION:GUID
  private region = ""; // your target AWS region (S3/STS calls)
  private externalId?: string;

  // cached state
  private cachedAssumed?: BasicCreds | undefined;

  // ---- public API

  configure(roleArn: string, bucketArn: string, identityPoolArn: string, region: string) {
    this.roleArn = roleArn;
    this.s3BucketArn = bucketArn;
    this.identityPoolArn = identityPoolArn;
    this.region = region;
  }

  setExternalId(externalId: string) {
    this.externalId = externalId?.trim();
  }

  /** Clears the cached assumed-role credentials (forces a fresh AssumeRole next use). */
  clearCache() {
    this.cachedAssumed = undefined;
  }

  /** Returns an S3 client that uses the cached (or freshly-assumed) role credentials. */
  async getS3Client(targetRegion?: string): Promise<S3Client> {
    const creds = await this.getAssumedRoleCreds();
    return new S3Client({
      region: targetRegion ?? this.region,
      credentials: {
        accessKeyId: creds.accessKeyId,
        secretAccessKey: creds.secretAccessKey,
        sessionToken: creds.sessionToken,
      },
    });
  }

  /** Validate that we can assume and HEAD the bucket, with one retry on wrong-region. */
  async validateAccess(opts?: {
    durationSeconds?: number;
    retryOnWrongRegion?: boolean;
  }): Promise<AwsValidationResult> {
    const retryOnWrongRegion = opts?.retryOnWrongRegion ?? true;

    let bucket: string;
    try {
      bucket = AwsManager.bucketNameFromArn(this.s3BucketArn);
    } catch {
      return { ok: false, reason: "InvalidBucketArn" };
    }

    // first try with configured region
    const first = await this.tryHead(bucket, this.region);
    if (first.ok || !retryOnWrongRegion) return first;

    // 301 wrong region? try the hinted region once
    if (first.httpStatus === 301 && first.bucketRegion && first.bucketRegion !== this.region) {
      const retry = await this.tryHead(bucket, first.bucketRegion);
      return { ...retry, retried: true, attemptedRegion: this.region, bucketRegion: retry.bucketRegion ?? first.bucketRegion };
    }

    return first;
  }

  // ---- private helpers

  /** Parse identity pool ARN into { region, identityPoolId } */
  private static parseIdentityPoolArn(identityPoolArn: string): { region: string; identityPoolId: string } {
    // arn:aws:cognito-identity:REGION:ACCOUNT:identitypool/REGION:GUID
    const parts = identityPoolArn.split(":");
    if (parts.length < 6 || !identityPoolArn.includes("identitypool/")) {
      throw new Error("InvalidCognitoArn");
    }
    const region = parts[3];
    const identityPoolId = identityPoolArn.split("/")[1];
    if (!region || !identityPoolId) throw new Error("InvalidCognitoArn");
    return { region, identityPoolId };
  }

  /** Extract bucket name from arn:aws:s3:::bucket */
  private static bucketNameFromArn(bucketArn: string): string {
    const m = bucketArn.match(/^arn:(aws[a-zA-Z-]*)?:s3:::(?<bucket>[^/]+)$/);
    if (!m?.groups?.["bucket"]) throw new Error("InvalidBucketArn");
    return m.groups["bucket"];
  }

  /** Build a Cognito guest credential provider (unauthenticated identity). */
  private getGuestCredentialProvider() {
    const { region: idRegion, identityPoolId } = AwsManager.parseIdentityPoolArn(this.identityPoolArn);
    const identityClient = new CognitoIdentityClient({ region: idRegion });
    return fromCognitoIdentityPool({
      client: identityClient,
      identityPoolId,
    });
  }

  /** Build an STS client using Cognito guest creds. */
  private getStsClient(): STSClient {
    return new STSClient({
      region: this.region,
      credentials: this.getGuestCredentialProvider(),
    });
  }

  /** Is our cached assumed-role credential still valid (with a small safety window)? */
  private isCachedValid(): boolean {
    if (!this.cachedAssumed) return false;
    const now = Date.now();
    // refresh if less than 2 minutes left
    return this.cachedAssumed.expiration.getTime() - now > 2 * 60 * 1000;
  }

  /** Assume the target role (or reuse cached creds). */
  private async getAssumedRoleCreds(opts?: { durationSeconds?: number }): Promise<BasicCreds> {
    if (this.isCachedValid()) return this.cachedAssumed!;

    if (!this.roleArn || !this.identityPoolArn || !this.region) {
      throw new Error("AwsManagerNotConfigured");
    }

    const sts = this.getStsClient();

    // (optional) quick sanity: who am I?
    // const who = await sts.send(new GetCallerIdentityCommand());
    // console.log("caller:", who);

    const cmdInput: any = {
      RoleArn: this.roleArn,
      RoleSessionName: `dyvr-${Date.now()}`,
      DurationSeconds: opts?.durationSeconds ?? 3600,
    };
    if (this.externalId) {
      // only attach if provided; otherwise omit (same-account setups typically don't need it)
      cmdInput.ExternalId = this.externalId;
    }

    let out: any;
    try {
      out = await sts.send(new AssumeRoleCommand(cmdInput));
    } catch (e) {
      // surface a consistent error
      const err = e as any;
      err.__stage = "AssumeRole";
      throw err;
    }
    if (!out.Credentials) throw new Error("AssumeRoleNoCredentials");

    this.cachedAssumed = {
      accessKeyId: out.Credentials.AccessKeyId!,
      secretAccessKey: out.Credentials.SecretAccessKey!,
      sessionToken: out.Credentials.SessionToken!,
      expiration: new Date(out.Credentials.Expiration!),
    };
    return this.cachedAssumed;
  }

  /** Try a HEAD on the bucket in a specific region using assumed creds. */
  private async tryHead(bucket: string, rgn: string): Promise<AwsValidationResult> {
    let creds: BasicCreds;
    try {
      creds = await this.getAssumedRoleCreds({ durationSeconds: 900 });
    } catch (e) {
      // map STS failure to your result type
      return { ok: false, reason: "AssumeRoleFailed" };
    }

    const s3 = new S3Client({
      region: rgn,
      credentials: {
        accessKeyId: creds.accessKeyId,
        secretAccessKey: creds.secretAccessKey,
        sessionToken: creds.sessionToken,
      },
    });

    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
      return {
        ok: true,
        reason: "Ok",
        httpStatus: 200,
        attemptedRegion: this.region,
        bucketRegion: rgn,
      };
    } catch (err) {
      const e = err as S3ServiceException & { $response?: { headers?: Record<string, string> } };
      const status = e.$metadata?.httpStatusCode as number;
      const hinted = e.$response?.headers?.["x-amz-bucket-region"];

      if (status === 301) {
        return {
          ok: false,
          reason: "WrongRegion",
          httpStatus: status,
          attemptedRegion: this.region,
          bucketRegion: hinted ?? rgn,
        };
      }
      if (status === 403) {
        return {
          ok: false,
          reason: "AccessDenied",
          httpStatus: status,
          attemptedRegion: this.region,
          bucketRegion: hinted ?? rgn,
        };
      }
      if (status === 404) {
        return {
          ok: false,
          reason: "NoSuchBucket",
          httpStatus: status,
          attemptedRegion: this.region,
          bucketRegion: hinted ?? rgn,
        };
      }
      return {
        ok: false,
        reason: "NetworkOrUnknown",
        httpStatus: status,
        attemptedRegion: this.region,
        bucketRegion: hinted ?? rgn,
      };
    }
  }
}
