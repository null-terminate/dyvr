import React, { useState } from 'react';
import { useMainProcess } from '../context/MainProcessContext';
import { AwsValidationResult } from '@/types';

interface CreateProjectDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (projectName: string, folderOrBucketArn: string, roleArn?: string) => void;
}

const AWS_REGIONS = [
  'eu-west-1', 'eu-west-2', 'eu-west-3', 'eu-central-1', 'eu-south-2',
  'us-east-1', 'us-west-2',
  'ap-south-1', 'ap-southeast-1', 'ap-southeast-2',
  'ap-northeast-1', 'ap-northeast-2',
];

const CreateProjectDialog: React.FC<CreateProjectDialogProps> = ({ isOpen, onClose, onSubmit }) => {
  const [projectName, setProjectName] = useState('');
  const [target, setTarget] = useState<'local' | 'aws'>('local');

  // Local
  const [folderPath, setFolderPath] = useState('');

  // AWS
  const [awsBucketArn, setAwsBucketArn] = useState('');
  const [cognitoIdentityPoolArn, setCognitoIdentityPoolArn] = useState('');
  const [awsRoleArn, setAwsRoleArn] = useState('');
  const [awsRegion, setAwsRegion] = useState<string>('eu-south-2');

  // UI
  const [error, setError] = useState<string | null>(null);
  const [awsStatus, setAwsStatus] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);

  const api = useMainProcess();

  const handleSelectFolder = () => {
    if (api) {
      api.selectFolder((selectedPath: string | null) => {
        if (selectedPath) setFolderPath(selectedPath);
      });
    }
  };

  const validateAws = async (): Promise<AwsValidationResult | null> => {
    if (!api) {
      setError('Validation service is unavailable. Please try again.');
      return null;
    }

    const bucketArn = awsBucketArn.trim();
    const roleArn = awsRoleArn.trim();
    const region = awsRegion.trim();
    const cognitoArn = cognitoIdentityPoolArn.trim();

    if (!bucketArn) { setError('S3 bucket ARN is required'); return null; }
    if (!roleArn)   { setError('Access role ARN is required'); return null; }
    if (!region)    { setError('AWS region is required'); return null; }
    if (!cognitoArn) { setError('Cognito Identity Pool ARN is required'); return null; }

    setError(null);
    setAwsStatus(null);
    setValidating(true);
    try {
      const res: AwsValidationResult = await api.verifyRoleAndBucketAccess(roleArn, bucketArn, cognitoArn, region);
      if (res.ok) {
        setAwsStatus(`Access OK${res.bucketRegion ? ` (region: ${res.bucketRegion})` : ''}`);
      } else {
        let msg = 'Could not access the bucket.';
        if (res.reason === 'WrongRegion' && res.bucketRegion) {
          msg = `Bucket seems to be in ${res.bucketRegion}.`;
        } else if (res.reason === 'AccessDenied') {
          msg = 'Access denied. Check the role’s permissions and trust policy.';
        } else if (res.reason === 'NoSuchBucket') {
          msg = 'Bucket not found. Check the ARN.';
        } else if (res.reason === 'AssumeRoleFailed') {
          msg = 'Failed to assume the role. Check trust policy/ExternalId.';
        }
        setError(msg);
      }
      return res;
    } catch (e: any) {
      setError(e?.message || 'Validation failed due to an unexpected error.');
      return null;
    } finally {
      setValidating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!projectName.trim()) {
      setError('Project name is required');
      return;
    }

    if (target === 'local') {
      if (!folderPath.trim()) {
        setError('Folder path is required');
        return;
      }
      onSubmit(projectName.trim(), folderPath.trim());
      resetForm();
      return;
    }

    // target === 'aws' → validate first
    const res = await validateAws();
    if (!res || !res.ok) return; // block submit on failed validation

    // Proceed with the original API (keeping your existing signature)
    onSubmit(projectName.trim(), awsBucketArn.trim(), awsRoleArn.trim());
    resetForm();
  };

  const resetForm = () => {
    setProjectName('');
    setFolderPath('');
    setAwsBucketArn('');
    setAwsRoleArn('');
    setAwsRegion('eu-south-2');
    setCognitoIdentityPoolArn('');
    setTarget('local');
    setError(null);
    setAwsStatus(null);
    setValidating(false);
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="create-project-title">
        <h2 id="create-project-title">Create New Project</h2>
        <form onSubmit={handleSubmit}>
          {/* Project name */}
          <div className="form-group">
            <label htmlFor="projectName">Project Name:</label>
            <input
              type="text"
              id="projectName"
              value={projectName}
              onChange={(e) => { setProjectName(e.target.value); if (error) setError(null); }}
              placeholder="Enter project name"
              autoFocus
            />
          </div>

          {/* Target selector */}
          <fieldset className="radio-group">
            <legend>Location</legend>
            <label className="radio-option">
              <input
                type="radio"
                name="projectTarget"
                value="local"
                checked={target === 'local'}
                onChange={() => { setTarget('local'); setError(null); }}
              />
              Local Folder
            </label>
            <label className="radio-option">
              <input
                type="radio"
                name="projectTarget"
                value="aws"
                checked={target === 'aws'}
                onChange={() => { setTarget('aws'); setError(null); }}
              />
              S3 Bucket
            </label>
          </fieldset>

          {/* Local form group */}
          {target === 'local' && (
            <div className="form-group">
              <label htmlFor="folderPath">Parent Folder:</label>
              <div className="folder-input">
                <input
                  type="text"
                  id="folderPath"
                  value={folderPath}
                  onChange={(e) => { setFolderPath(e.target.value); if (error) setError(null); }}
                  placeholder="Select parent folder"
                  readOnly
                />
                <button type="button" onClick={handleSelectFolder}>Browse...</button>
              </div>
            </div>
          )}

          {/* AWS form group */}
          {target === 'aws' && (
            <>
              <div className="form-group">
                <label htmlFor="awsBucketArn">S3 Bucket ARN:</label>
                <input
                  type="text"
                  id="awsBucketArn"
                  value={awsBucketArn}
                  onChange={(e) => { setAwsBucketArn(e.target.value); if (error) setError(null); }}
                  placeholder="arn:aws:s3:::my-bucket"
                  inputMode="text"
                />
                <label htmlFor="awsRoleArn">Access Role ARN:</label>
                <input
                  type="text"
                  id="awsRoleArn"
                  value={awsRoleArn}
                  onChange={(e) => { setAwsRoleArn(e.target.value); if (error) setError(null); }}
                  placeholder="arn:aws:iam::123456789012:role/MyRole"
                  inputMode="text"
                />
                <label htmlFor="cognitoIdentityPoolId">Cognito Identity Pool ARN:</label>
                <input
                  type="text"
                  id="cognitoIdentityPoolId"
                  value={cognitoIdentityPoolArn}
                  onChange={(e) => { setCognitoIdentityPoolArn(e.target.value); if (error) setError(null); }}
                  placeholder="arn:aws:cognito:us-west-2:123456789012:identitypool/us-west-2:abcd1234-5678-90ab-cdef-EXAMPLE"
                  inputMode="text"
                />
                <label htmlFor="awsRegion">AWS Region:</label>
                <select
                  id="awsRegion"
                  value={awsRegion}
                  onChange={(e) => setAwsRegion(e.target.value)}
                >
                  {AWS_REGIONS.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div className="form-row">
                <button
                  type="button"
                  onClick={validateAws}
                  disabled={validating || !awsBucketArn.trim() || !awsRoleArn.trim()}
                  aria-busy={validating}
                >
                  {validating ? 'Validating…' : 'Validate AWS Access'}
                </button>
                {awsStatus && <span className="status ok" role="status">{awsStatus}</span>}
              </div>
            </>
          )}

          {error && <div className="error-message" role="alert">{error}</div>}

          <div className="modal-actions">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" disabled={validating}>
              {validating ? 'Please wait…' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>

      <style>{`
        .modal-overlay {
          position: fixed; inset: 0;
          background-color: rgba(0,0,0,0.5);
          display: flex; justify-content: center; align-items: center;
          z-index: 1000;
        }
        .modal-content {
          background-color: #fff;
          padding: 20px;
          border-radius: 8px;
          width: 560px;
          max-width: 92%;
          box-shadow: 0 10px 30px rgba(0,0,0,0.2);
        }
        .form-group { margin-bottom: 14px; }
        .form-group label {
          display: block; margin-bottom: 6px; font-weight: 600;
        }
        .form-group input, .form-group select {
          width: 100%; padding: 8px 10px;
          border: 1px solid #ccc; border-radius: 6px;
        }
        .folder-input { display: flex; gap: 10px; }
        .folder-input input { flex: 1; }
        .radio-group {
          margin-bottom: 14px; border: 1px solid #eee;
          padding: 10px 12px; border-radius: 6px;
        }
        .radio-group legend { font-weight: 700; padding: 0 4px; }
        .radio-option { display: inline-flex; align-items: center; gap: 6px; margin-right: 16px; cursor: pointer; }
        .form-row { display: flex; align-items: center; gap: 12px; margin-top: 6px; }
        .status.ok { color: #2a7; font-weight: 600; }
        .error-message { color: #c00; margin-top: 8px; }
        .modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
        button[disabled] { opacity: 0.6; cursor: not-allowed; }
      `}</style>
    </div>
  );
};

export default CreateProjectDialog;
