const { S3Client } = require("@aws-sdk/client-s3");

// Single shared S3 client, reused across requests.
//
// Credentials: if AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY are set (local
// development, or legacy setups) they are used explicitly. If they are NOT set,
// the SDK's default provider chain is used — on Elastic Beanstalk this means the
// EC2 instance profile (IAM role), so no long-lived keys need to be stored.
// AWS_SESSION_TOKEN is only needed for temporary credentials (keys starting "ASIA").
const hasExplicitKeys =
  process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY;

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  ...(hasExplicitKeys
    ? {
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
          ...(process.env.AWS_SESSION_TOKEN
            ? { sessionToken: process.env.AWS_SESSION_TOKEN }
            : {}),
        },
      }
    : {}),
});

module.exports = s3Client;
