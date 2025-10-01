# Project Manager

A desktop application built with Electron and React for managing projects with source data folders.

## Features

- Create and manage projects
- Add source folders to projects
- Create views for data visualization
- Scan JSON data from source folders
- Query and filter data

## Tech Stack

- **Electron**: Cross-platform desktop application framework
- **React**: UI library for building user interfaces
- **TypeScript**: Type-safe JavaScript
- **React Router**: Navigation for React applications
- **SQLite**: Local database for storing project data
- **Webpack**: Module bundler for the renderer process

## Project Structure

```
project-manager/
├── dist/                  # Compiled output
├── src/
│   ├── main/              # Electron main process code
│   │   ├── DatabaseManager.ts
│   │   ├── DataPersistence.ts
│   │   ├── JSONScanner.ts
│   │   ├── ProjectManager.ts
│   │   └── ViewManager.ts
│   ├── renderer/          # React renderer process code
│   │   ├── components/    # React components
│   │   ├── context/       # React context providers
│   │   ├── pages/         # React pages
│   │   ├── styles/        # CSS styles
│   │   ├── types/         # TypeScript type definitions
│   │   ├── index.html     # HTML template
│   │   └── index.tsx      # React entry point
│   ├── types/             # Shared type definitions
│   └── preload.ts         # Preload script for IPC communication
├── tests/                 # Test files
├── main.ts                # Electron main process entry point
├── package.json           # Project dependencies and scripts
├── tsconfig.json          # TypeScript configuration
└── webpack.config.js      # Webpack configuration
```

## Development

### Prerequisites

- Node.js (v18 or higher)
- npm (v9 or higher)

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/project-manager.git
cd project-manager

# Install dependencies
npm install
```

### Development Scripts

```bash
# Build the application
npm run build

# Run the application
npm start

# Development mode with hot reloading
npm run dev

# Run webpack dev server for renderer only
npm run dev:renderer

# Run tests
npm test

# Watch mode for tests
npm run test:watch

# Clean build output
npm run clean
```

### Building for Production

```bash
# Build for production
npm run package

# Build for macOS
npm run package:mac

# Build directory only (for testing)
npm run package:dir

# Create distribution packages
npm run dist
```

## IPC Communication

The application uses Electron's IPC (Inter-Process Communication) system to communicate between the main process and the renderer process. The preload script exposes a safe API to the renderer process, which is then used by the React components.

## Distribution

Outside the app store:

1. Export the following variables into the Environment:
    ```
    export APPLE_ID="{apple-id-email-address}"
    export APPLE_APP_SPECIFIC_PASSWORD="{from-https://account.apple.com/account/manage->App-Specific-Passwords}"
    ```
2. `<key>com.apple.security.app-sandbox</key><true/>` should not be present in the entitlements files.

## Accessing AWS (Outside Amazon)

In order to access secured s3 buckets using an IAM Role, we need to assume the role from dyvr. In order to allow this access, we will have to set up some kind of authentication for dyvr to be able to use STS to assume the role. In order to do this, we will set up a cognito identity pool with a guest user IAM role.

We will need to create a string called the external ID which our AWS resources will verify before accepting the requests from dyvr. in the `.env` file, create a variable called

```
AWS_EXTERNAL_ID=<your-chosen-external-id>
```

### Step 1: Create a Cognito Identity Pool

Let's go to cognito and create an Identity Pool. In user access, we need to select *Guest Access* since we don't authenticate users to use dyvr. This will give every dyvr user a particular AWS Role to access AWS Resources using the *Guest Role*. Give the guest role a name and create the identity pool.

### Step 2: Create IAM Role to access the S3 Bucket

We need to create a role that has access to the S3 bucket we want to read from. This is the role that will be assumed by dyvr guest role to read from the S3 bucket. Create a new IAM Role and grant access to the particular bucket you need. 

In the Trust relationships, add the following trust policy:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Principal": {
                "AWS": [
                    "arn:aws:sts::<Account_Number>:assumed-role/<role-name-in-step-1>/CognitoIdentityCredentials",
                    "arn:aws:iam::<Account_Number>:role/service-role/<role-name-in-step-1>"
                ]
            },
            "Action": "sts:AssumeRole",
            "Condition": {
                "StringEquals": {
                    "sts:ExternalId": "<your-chosen-external-id>"
                }
            }
        }
    ]
}
```

This trust relationship allows the guest cognito pool to access the S3 bucket access role in your account.

### Step 3: Create Permission Policy on Guest Role

We need to allow the guest role to assume the S3 Bucket access role so we need to add a permissions policy:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Sid": "AssumeS3AccessRole",
            "Effect": "Allow",
            "Action": "sts:AssumeRole",
            "Resource": "arn:aws:iam::<Account_Number>:role/<role-name-in-step-2>",
            "Condition": {
                "StringEquals": {
                    "sts:ExternalId": "<your-chosen-external-id>"
                }
            }
        }
    ]
}
```

Now, on passing these credentials while creating a project, you should have access to your AWS Account.


## License

MIT


![Repository Image](./src/assets/Scuba.png)