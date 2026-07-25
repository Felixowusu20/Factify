'use client';

import { useEffect, useState } from 'react';
import { Lock, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAdminStore } from '@/store/admin-store';
import { defaultSiteSettings } from '@/lib/cms/defaults';
import type { CMSSiteSettings } from '@/types';

export default function CMSSettingsForm() {
  const { siteSettings, updateSiteSettings, loadCmsData } = useAdminStore();
  const [form, setForm] = useState<CMSSiteSettings>(defaultSiteSettings);
  const [saved, setSaved] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirmation, setResetConfirmation] = useState('');
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (siteSettings) setForm(siteSettings);
  }, [siteSettings]);

  const handleSave = async () => {
    const ok = await updateSiteSettings(form);
    if (ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }

    setChangingPassword(true);
    try {
      const response = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error ?? 'Failed to change password');
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Admin password changed');
    } catch {
      toast.error('Failed to change password');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleResetData = async () => {
    setResetting(true);
    try {
      const response = await fetch('/api/admin/reset-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: resetPassword,
          confirmation: resetConfirmation,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error ?? 'Failed to reset site data');
        return;
      }

      setResetPassword('');
      setResetConfirmation('');
      await loadCmsData();
      toast.success('All site data was reset to defaults');
    } catch {
      toast.error('Failed to reset site data');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Brand Identity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Site Name</Label>
            <Input value={form.siteName} onChange={(e) => setForm({ ...form, siteName: e.target.value })} className="mt-1.5" />
          </div>
          <div>
            <Label>Tagline</Label>
            <Input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="mt-1.5" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Hero Section</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Headline</Label>
            <Input value={form.heroHeadline} onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })} className="mt-1.5" />
          </div>
          <div>
            <Label>Subheadline</Label>
            <textarea
              rows={3}
              value={form.heroSubheadline}
              onChange={(e) => setForm({ ...form, heroSubheadline: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-factify-gray px-4 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-factify-gold resize-none"
            />
          </div>
          <div>
            <Label>How-To Video URL</Label>
            <Input
              type="url"
              placeholder="https://www.youtube.com/watch?v=... or https://.../video.mp4"
              value={form.heroVideoUrl}
              onChange={(e) => setForm({ ...form, heroVideoUrl: e.target.value })}
              className="mt-1.5"
            />
            <p className="mt-1.5 text-xs text-factify-gray-dark">
              Paste a full YouTube link (watch, youtu.be, Shorts, or Live), Vimeo link, or direct
              .mp4 URL. Leave empty to show the default animated card. You can also set this from
              CMS → Pages → Home Page.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Call to Action</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>CTA Headline</Label>
            <Input value={form.ctaHeadline} onChange={(e) => setForm({ ...form, ctaHeadline: e.target.value })} className="mt-1.5" />
          </div>
          <div>
            <Label>CTA Button Text</Label>
            <Input value={form.ctaButtonText} onChange={(e) => setForm({ ...form, ctaButtonText: e.target.value })} className="mt-1.5" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Team Section</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Section headline</Label>
            <Input
              value={form.teamHeadline}
              onChange={(e) => setForm({ ...form, teamHeadline: e.target.value })}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label>Section description</Label>
            <textarea
              rows={2}
              value={form.teamSubheadline}
              onChange={(e) => setForm({ ...form, teamSubheadline: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-factify-gray px-4 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-factify-gold resize-none"
            />
          </div>
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.showTeamOnHome}
              onChange={(e) => setForm({ ...form, showTeamOnHome: e.target.checked })}
              className="h-4 w-4 rounded border-factify-gray text-factify-gold focus:ring-factify-gold"
            />
            <span className="text-sm text-factify-navy">Show leadership team on the home page</span>
          </label>
        </CardContent>
      </Card>

      <Button onClick={handleSave}>
        <Save className="h-4 w-4" />
        {saved ? 'Saved!' : 'Save Settings'}
      </Button>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="h-5 w-5" />
            Admin Password
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-factify-gray-dark">
            Change the password used to sign in to this admin account.
          </p>
          <div>
            <Label htmlFor="current-password">Current password</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="mt-1.5"
              minLength={8}
            />
          </div>
          <div>
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1.5"
              minLength={8}
            />
          </div>
          <Button
            variant="navy"
            onClick={handleChangePassword}
            disabled={
              changingPassword ||
              !currentPassword ||
              newPassword.length < 8 ||
              !confirmPassword
            }
          >
            <Lock className="h-4 w-4" />
            {changingPassword ? 'Changing Password...' : 'Change Password'}
          </Button>
        </CardContent>
      </Card>

      <Card className="border-red-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-red-700">
            <Trash2 className="h-5 w-5" />
            Danger Zone
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="font-medium text-factify-navy">Reset all site data</p>
            <p className="mt-1 text-sm text-factify-gray-dark">
              Permanently deletes verification reports, articles, testimonials, and team members,
              then restores pages and site settings to their defaults. Your admin account is kept.
            </p>
          </div>
          <div>
            <Label htmlFor="reset-password">Admin password</Label>
            <Input
              id="reset-password"
              type="password"
              autoComplete="current-password"
              value={resetPassword}
              onChange={(event) => setResetPassword(event.target.value)}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="reset-confirmation">
              Type <span className="font-bold">RESET</span> to confirm
            </Label>
            <Input
              id="reset-confirmation"
              value={resetConfirmation}
              onChange={(event) => setResetConfirmation(event.target.value)}
              className="mt-1.5"
              placeholder="RESET"
            />
          </div>
          <Button
            variant="destructive"
            onClick={handleResetData}
            disabled={resetting || !resetPassword || resetConfirmation !== 'RESET'}
          >
            <Trash2 className="h-4 w-4" />
            {resetting ? 'Resetting Site Data...' : 'Reset All Site Data'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
