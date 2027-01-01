import { useRef, useState } from 'react';
import { Camera, Trash2, Save, Lock } from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Button, Input, Textarea } from '../components/ui';

export default function ProfilePage() {
  const { user, updateUser, setToken } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const fileRef = useRef(null);

  const [profile, setProfile] = useState({
    name: user?.name || '',
    jobTitle: user?.jobTitle || '',
    bio: user?.bio || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPw, setSavingPw] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const { data } = await api.patch('/auth/me', {
        ...profile,
        themePreference: theme,
      });
      updateUser(data.data.user);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const { data } = await api.post('/auth/me/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      updateUser(data.data.user);
      toast.success('Profile picture updated.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      const { data } = await api.delete('/auth/me/avatar');
      updateUser(data.data.user);
      toast.success('Profile picture removed.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwords.newPassword !== passwords.confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      const { data } = await api.patch('/auth/change-password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      if (data.data?.token) setToken(data.data.token);
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <AppShell
      title="Your profile"
      subtitle="Manage your account details, avatar, appearance, and security."
    >
      <div className="max-w-2xl space-y-6">
        {/* Avatar & profile */}
        <form onSubmit={handleSaveProfile} className="surface-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-line">
            <Avatar user={user} size="xl" />
            <div className="space-y-2">
              <div>
                <h2 className="text-base font-bold text-ink">{user?.name}</h2>
                <p className="text-xs text-ink-muted">{user?.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={handleAvatarUpload}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={uploadingAvatar}
                  onClick={() => fileRef.current?.click()}
                >
                  <Camera className="w-3.5 h-3.5" /> Change photo
                </Button>
                {user?.avatarUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleRemoveAvatar}
                    className="text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </Button>
                )}
              </div>
            </div>
          </div>

          <Input
            label="Full name"
            value={profile.name}
            onChange={(e) => setProfile({ ...profile, name: e.target.value })}
            required
          />
          <Input
            label="Job title"
            placeholder="e.g. Senior Backend Engineer"
            value={profile.jobTitle}
            onChange={(e) => setProfile({ ...profile, jobTitle: e.target.value })}
          />
          <Textarea
            label="Bio"
            placeholder="Tell teammates what you focus on…"
            value={profile.bio}
            onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
          />

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink-secondary">Interface theme</span>
            <div className="flex gap-2">
              {['light', 'dark'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className={`px-4 py-2 rounded-lg border text-xs font-semibold capitalize transition-colors ${
                    theme === mode
                      ? 'bg-brand-soft border-brand text-brand'
                      : 'bg-surface border-line text-ink-secondary hover:text-ink'
                  }`}
                >
                  {mode} mode
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={savingProfile}>
              <Save className="w-4 h-4" /> Save profile
            </Button>
          </div>
        </form>

        {/* Password Change */}
        <form onSubmit={handleChangePassword} className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-line">
            <Lock className="w-4 h-4 text-brand" />
            <h2 className="text-base font-bold text-ink">Change password</h2>
          </div>

          <Input
            label="Current password"
            type="password"
            value={passwords.currentPassword}
            onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
            required
          />
          <Input
            label="New password"
            type="password"
            placeholder="Minimum 8 characters"
            value={passwords.newPassword}
            onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
            required
            minLength={8}
          />
          <Input
            label="Confirm new password"
            type="password"
            value={passwords.confirmPassword}
            onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
            required
            minLength={8}
          />

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="secondary" loading={savingPw}>
              Update password
            </Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
