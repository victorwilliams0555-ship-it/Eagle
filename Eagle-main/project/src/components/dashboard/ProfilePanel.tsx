import { useState, type ChangeEvent } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useAsyncData } from '@/lib/useAsyncData';
import { ACCOUNT_TYPES, GENDER_OPTIONS } from '@/lib/bankOptions';
import { formatDate } from '@/lib/locale';
import { Notice, Spinner, buttonVariants } from '@/components/ui/primitives';
import { formatAccountNumber } from '@/lib/accountNumber';
import type { Profile } from '@/types/bank';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export function ProfilePanel({ profile }: { profile: Profile }) {
  const { refreshProfile } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const photo = useAsyncData(async () => {
    if (!profile.avatar_path) return null;
    const { data, error: signError } = await supabase.storage.from('avatars').createSignedUrl(profile.avatar_path, 3600);
    if (signError || !data) throw new Error('Your photo could not be loaded.');
    return data.signedUrl;
  }, [profile.avatar_path]);

  const accountLabel = ACCOUNT_TYPES.find((type) => type.value === profile.account_type)?.label ?? 'Account';
  const genderLabel = GENDER_OPTIONS.find((option) => option.value === profile.gender)?.label ?? profile.gender;

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    setSuccess(null);
    const extension = PHOTO_TYPES[file.type];
    if (!extension) {
      setError('Choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError('Choose an image smaller than 5 MB.');
      return;
    }
    setUploading(true);
    const path = `${profile.id}/avatar-${Date.now()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from('avatars').upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) {
      setUploading(false);
      setError('Your photo could not be uploaded. Please try again.');
      return;
    }
    const { error: updateError } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', profile.id);
    if (updateError) {
      await supabase.storage.from('avatars').remove([path]);
      setUploading(false);
      setError('Your photo could not be saved. Please try again.');
      return;
    }
    if (profile.avatar_path) {
      await supabase.storage.from('avatars').remove([profile.avatar_path]);
    }
    setUploading(false);
    setSuccess('Your profile photo has been updated.');
    await refreshProfile();
  };

  const handleRemove = async () => {
    if (!profile.avatar_path) return;
    setError(null);
    setSuccess(null);
    setUploading(true);
    const { error: updateError } = await supabase.from('profiles').update({ avatar_path: null }).eq('id', profile.id);
    if (updateError) {
      setUploading(false);
      setError('Your photo could not be removed. Please try again.');
      return;
    }
    await supabase.storage.from('avatars').remove([profile.avatar_path]);
    setUploading(false);
    setSuccess('Your profile photo has been removed.');
    await refreshProfile();
  };

  const details: { label: string; value: string | null }[] = [
    { label: 'Full name', value: profile.full_name },
    { label: 'Email', value: profile.email },
    { label: 'Account number', value: formatAccountNumber(profile.account_number) },
    { label: 'Account type', value: accountLabel },
    { label: 'Currency', value: profile.currency },
    { label: 'Date of birth', value: formatDate(profile.date_of_birth) },
    { label: 'Gender', value: genderLabel },
    { label: 'Occupation', value: profile.occupation },
    { label: 'Nationality', value: profile.nationality },
    { label: 'Phone', value: profile.phone },
    { label: 'Address', value: [profile.address, profile.city, profile.state].filter(Boolean).join(', ') },
    { label: 'Member since', value: formatDate(profile.created_at) },
  ];

  return (
    <div className="space-y-8">
      <section className="flex flex-col items-center gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:p-8">
        <div className="relative h-28 w-28 shrink-0 [transform-style:preserve-3d]">
          <div className="absolute inset-0 overflow-hidden rounded-full bg-slate-900 shadow-xl shadow-slate-900/30 ring-4 ring-emerald-100">
            {photo.loading ? (
              <div className="flex h-full items-center justify-center">
                <Spinner label="Loading photo" />
              </div>
            ) : photo.data ? (
              <img src={photo.data} alt="Your profile" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-3xl font-bold text-emerald-400">
                {profile.full_name.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-4 text-center sm:text-left">
          <div>
            <p className="text-2xl font-bold text-slate-900">{profile.full_name}</p>
            <p className="text-sm text-slate-500">{profile.email}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 sm:justify-start">
            <label
              className={`${buttonVariants.dark} cursor-pointer ${uploading ? 'pointer-events-none opacity-60' : ''}`}
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Camera className="h-4 w-4" aria-hidden />}
              {profile.avatar_path ? 'Change photo' : 'Add photo'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handleUpload} disabled={uploading} />
            </label>
            {profile.avatar_path && (
              <button type="button" onClick={handleRemove} disabled={uploading} className={buttonVariants.ghost}>
                <Trash2 className="h-4 w-4" aria-hidden />
                Remove
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500">JPG, PNG or WebP, up to 5 MB. Only you and the bank can see your photo.</p>
        </div>
      </section>

      {photo.error && <Notice tone="error">{photo.error}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {success && <Notice tone="success">{success}</Notice>}

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="mb-6 text-lg font-bold text-slate-900">Your details</h2>
        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {details.map((item) => (
            <div key={item.label} className="border-b border-slate-100 pb-4">
              <dt className="text-xs font-semibold uppercase tracking-widest text-slate-500">{item.label}</dt>
              <dd className="mt-1 text-base font-medium text-slate-900">{item.value || 'Not provided'}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-xs text-slate-500">To change your contact details, use the Settings tab.</p>
      </section>
    </div>
  );
}
