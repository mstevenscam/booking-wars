/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-2F-1 — Google Drive Connection & Setup Guide Modal
 *
 * Strict Verification Standards:
 * - Real Google Drive connection guide only — no simulated fake connection.
 * - Displays exact environment variables required by the frontend client.
 * - Displays current origin for Google Cloud Console OAuth 2.0 authorized origins.
 * - Documents least-privilege OAuth scopes (drive.file, drive.metadata.readonly).
 */

import React from 'react';
import { ExternalLink, CheckCircle2, AlertCircle, Key, ShieldCheck, HardDrive } from 'lucide-react';
import { googleDriveService, GOOGLE_DRIVE_SCOPES } from './googleDriveService';
import { ArenaModal } from '../components/ui/ArenaModal';
import { ArenaPanel } from '../components/ui/ArenaPanel';
import { ArenaButton } from '../components/ui/ArenaButton';
import { ArenaStatusBadge } from '../components/ui/ArenaStatusBadge';

interface GoogleDriveSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GoogleDriveSetupModal: React.FC<GoogleDriveSetupModalProps> = ({
  isOpen,
  onClose,
}) => {
  const configStatus = googleDriveService.getConfigStatus();
  const currentOrigin = typeof window !== 'undefined'
    ? (window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
        ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
        : window.location.origin)
    : 'https://...';

  return (
    <ArenaModal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="Google Drive Integration Setup"
      description="Connect your Google Drive card scan repository with least-privilege file permissions."
      icon={<HardDrive className="w-4 h-4" aria-hidden="true" />}
      footer={
        <ArenaButton variant="primary" size="md" onClick={onClose}>
          Close Guide
        </ArenaButton>
      }
    >
      <div className="space-y-5 text-xs" style={{ color: 'var(--bw-text-secondary)' }}>
        {/* Status Box */}
        <ArenaPanel
          variant="iron"
          padding="md"
          style={
            configStatus.isConfigured
              ? {
                  backgroundColor: 'var(--bw-emerald-deep)',
                  borderColor: 'rgba(110, 231, 183, 0.45)',
                }
              : {
                  backgroundColor: 'rgba(122, 87, 31, 0.2)',
                  borderColor: 'var(--bw-border-brass-strong)',
                }
          }
        >
          <div className="flex items-start gap-3">
            {configStatus.isConfigured ? (
              <CheckCircle2
                className="w-5 h-5 shrink-0 mt-0.5"
                style={{ color: 'var(--bw-emerald-bright)' }}
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="w-5 h-5 shrink-0 mt-0.5"
                style={{ color: 'var(--bw-brass-bright)' }}
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="font-bold text-sm"
                  style={{ color: 'var(--bw-text-primary)' }}
                >
                  {configStatus.isConfigured
                    ? 'Google Drive Client Configured'
                    : 'Google Drive Credentials Required'}
                </span>
                <ArenaStatusBadge status={configStatus.isConfigured ? 'success' : 'warning'}>
                  {configStatus.isConfigured ? 'Configured' : 'Setup Required'}
                </ArenaStatusBadge>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--bw-text-secondary)' }}>
                {configStatus.isConfigured
                  ? `OAuth Web Client ID is configured (${configStatus.clientId}). You can connect and select card scan files from your Drive folders.`
                  : 'To enable direct browsing of your Google Drive account, your Google Cloud project credentials must be added to your environment.'}
              </p>
            </div>
          </div>
        </ArenaPanel>

        {/* Setup Checklist */}
        <ArenaPanel
          variant="iron"
          padding="md"
          title={
            <span className="inline-flex items-center gap-2">
              <Key className="w-4 h-4 shrink-0" style={{ color: 'var(--bw-brass-bright)' }} aria-hidden="true" />
              <span>Google Cloud Configuration Instructions</span>
            </span>
          }
        >
          <ol className="space-y-2.5 list-decimal list-inside leading-relaxed">
            <li
              className="p-2.5 rounded-lg border"
              style={{
                backgroundColor: 'var(--bw-surface-obsidian)',
                borderColor: 'var(--bw-border-iron)',
              }}
            >
              <strong style={{ color: 'var(--bw-text-primary)' }}>Enable Required APIs:</strong> In your{' '}
              <a
                href="https://console.cloud.google.com/apis/library"
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--bw-cobalt-bright)' }}
                className="underline inline-flex items-center gap-1 hover:opacity-85 transition-opacity duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)] rounded"
              >
                Google Cloud Console <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
              , enable both <strong style={{ color: 'var(--bw-text-primary)' }}>Google Drive API</strong> and{' '}
              <strong style={{ color: 'var(--bw-text-primary)' }}>Google Picker API</strong>.
            </li>

            <li
              className="p-2.5 rounded-lg border"
              style={{
                backgroundColor: 'var(--bw-surface-obsidian)',
                borderColor: 'var(--bw-border-iron)',
              }}
            >
              <strong style={{ color: 'var(--bw-text-primary)' }}>Configure OAuth Consent Screen:</strong> Set User Type to{' '}
              <em>External</em> or <em>Internal</em> and add test user email addresses.
            </li>

            <li
              className="p-2.5 rounded-lg border"
              style={{
                backgroundColor: 'var(--bw-surface-obsidian)',
                borderColor: 'var(--bw-border-iron)',
              }}
            >
              <strong style={{ color: 'var(--bw-text-primary)' }}>Create OAuth 2.0 Web Client:</strong> Under{' '}
              <em>APIs &amp; Services &gt; Credentials &gt; Create Credentials &gt; OAuth client ID</em>:
              <ul
                className="list-disc list-inside mt-1.5 pl-2 space-y-1"
                style={{ color: 'var(--bw-text-muted)' }}
              >
                <li>
                  Application type: <strong style={{ color: 'var(--bw-text-primary)' }}>Web application</strong>
                </li>
                <li>
                  Name: <strong style={{ color: 'var(--bw-text-primary)' }}>Booking Wars Card Archive</strong>
                </li>
                <li>
                  Authorized JavaScript origin:{' '}
                  <code
                    className="bw-font-mono px-1.5 py-0.5 rounded border break-all"
                    style={{
                      backgroundColor: 'var(--bw-surface-iron-950)',
                      borderColor: 'var(--bw-border-brass)',
                      color: 'var(--bw-brass-bright)',
                    }}
                  >
                    {currentOrigin}
                  </code>
                </li>
              </ul>
            </li>

            <li
              className="p-2.5 rounded-lg border"
              style={{
                backgroundColor: 'var(--bw-surface-obsidian)',
                borderColor: 'var(--bw-border-iron)',
              }}
            >
              <strong style={{ color: 'var(--bw-text-primary)' }}>Create API Key:</strong> Create an API Key in Credentials restricted to{' '}
              <em>Google Picker API</em>.
            </li>

            <li
              className="p-2.5 rounded-lg border"
              style={{
                backgroundColor: 'var(--bw-surface-obsidian)',
                borderColor: 'var(--bw-border-iron)',
              }}
            >
              <strong style={{ color: 'var(--bw-text-primary)' }}>Set Environment Variables:</strong> Set in your local environment file (e.g.{' '}
              <code>.env.local</code>):
              <pre
                className="bw-font-mono mt-1.5 p-2.5 rounded border text-[11px] overflow-x-auto"
                style={{
                  backgroundColor: 'var(--bw-surface-iron-950)',
                  borderColor: 'var(--bw-border-iron)',
                  color: 'var(--bw-cobalt-bright)',
                }}
              >
{`VITE_GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
VITE_GOOGLE_API_KEY="your-google-api-key"`}
              </pre>
            </li>
          </ol>
        </ArenaPanel>

        {/* Privacy & Scopes Notice */}
        <ArenaPanel variant="elevated" padding="md">
          <div className="space-y-2">
            <div
              className="flex items-center gap-2 font-bold"
              style={{ color: 'var(--bw-emerald-bright)' }}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Least-Privilege Scopes</span>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--bw-text-secondary)' }}>
              Booking Wars requests read-only file access restricted to files you select via Google Picker. Your files in Google Drive are never altered or deleted:
            </p>
            <div className="space-y-1 bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
              {GOOGLE_DRIVE_SCOPES.map((s) => (
                <div
                  key={s}
                  className="px-2.5 py-1 rounded border truncate"
                  style={{
                    backgroundColor: 'var(--bw-surface-obsidian)',
                    borderColor: 'var(--bw-border-iron)',
                  }}
                >
                  • {s}
                </div>
              ))}
            </div>
          </div>
        </ArenaPanel>
      </div>
    </ArenaModal>
  );
};
