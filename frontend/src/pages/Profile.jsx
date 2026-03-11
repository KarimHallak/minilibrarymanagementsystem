import React, { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { auth as authApi, ai as aiApi } from '../api';

export default function Profile() {
  const { user, loading, login } = useAuth();
  const [editMode, setEditMode] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [profilePictureUrl, setProfilePictureUrl] = useState(user?.profilePictureUrl ?? '');
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [imageError, setImageError] = useState(false);
  const [generateLoading, setGenerateLoading] = useState(false);
  const [generateError, setGenerateError] = useState('');
  const [generatedImageUrl, setGeneratedImageUrl] = useState(null);
  const [readingSummary, setReadingSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryGenerateLoading, setSummaryGenerateLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  useEffect(() => {
    if (!user) return;
    setSummaryLoading(true);
    setSummaryError('');
    authApi
      .getSummary()
      .then((data) => setReadingSummary(data.summary ?? null))
      .catch(() => setReadingSummary(null))
      .finally(() => setSummaryLoading(false));
  }, [user]);

  if (!loading && !user) return <Navigate to="/login" replace />;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError('');
    setSaveLoading(true);
    try {
      const { user: updatedUser, token } = await authApi.updateProfile({
        name: name.trim() || user.name,
        profilePictureUrl: profilePictureUrl.trim() || null,
      });
      login(updatedUser, token);
      setEditMode(false);
      setImageError(false);
    } catch (err) {
      setSaveError(err.data?.error || err.message);
    } finally {
      setSaveLoading(false);
    }
  };

  const handleGenerateProfileImage = async () => {
    setGenerateError('');
    setGenerateLoading(true);
    setGeneratedImageUrl(null);
    try {
      const { profileImageUrl } = await aiApi.generateProfileImage();
      setGeneratedImageUrl(profileImageUrl);
    } catch (err) {
      setGenerateError(err.data?.error || err.message);
    } finally {
      setGenerateLoading(false);
    }
  };

  const handleGenerateReadingSummary = async () => {
    setSummaryError('');
    setSummaryGenerateLoading(true);
    try {
      const { summary } = await aiApi.generateReadingSummary();
      setReadingSummary(summary);
    } catch (err) {
      setSummaryError(err.data?.error || err.message);
    } finally {
      setSummaryGenerateLoading(false);
    }
  };

  const handleUseGeneratedAsProfile = async () => {
    if (!generatedImageUrl) return;
    setSaveError('');
    setSaveLoading(true);
    try {
      const { user: updatedUser, token } = await authApi.updateProfile({
        name: user.name,
        profilePictureUrl: generatedImageUrl,
      });
      login(updatedUser, token);
      setProfilePictureUrl(generatedImageUrl);
      setGeneratedImageUrl(null);
      setImageError(false);
    } catch (err) {
      setSaveError(err.data?.error || err.message);
    } finally {
      setSaveLoading(false);
    }
  };

  const pictureUrl = (editMode ? profilePictureUrl.trim() : user?.profilePictureUrl) || generatedImageUrl || '';
  const showPlaceholder = !pictureUrl || imageError;

  return (
    <div className="profile-page">
      <h1>My profile</h1>
      <div className="profile-card">
        <div className="profile-picture-wrap">
          {pictureUrl && (
            <img
              src={pictureUrl}
              alt=""
              className={`profile-picture ${showPlaceholder ? 'profile-picture-hidden' : ''}`}
              onError={() => setImageError(true)}
              onLoad={() => setImageError(false)}
            />
          )}
          <div className={`profile-picture-placeholder ${showPlaceholder ? 'show' : ''}`}>
            {user?.name?.charAt(0)?.toUpperCase() || '?'}
          </div>
        </div>
        {!editMode ? (
          <>
            <p className="profile-name">{user?.name}</p>
            <p className="profile-email">{user?.email}</p>
            {user?.isAdmin && <span className="admin-badge">Admin</span>}
            <button type="button" className="btn-edit-profile" onClick={() => { setEditMode(true); setName(user?.name ?? ''); setProfilePictureUrl(user?.profilePictureUrl ?? ''); setSaveError(''); setImageError(false); }}>
              Edit profile
            </button>
            <div className="profile-ai-section">
              <p className="profile-ai-hint">Generate a profile image based on the books you&apos;ve borrowed (AI).</p>
              <button type="button" className="btn-generate-avatar" onClick={handleGenerateProfileImage} disabled={generateLoading}>
                {generateLoading ? 'Generating…' : 'Generate AI profile image'}
              </button>
              {generateError && <p className="error">{generateError}</p>}
              {generatedImageUrl && (
                <div className="generated-image-actions">
                  <p className="generated-image-hint">Preview above. Use it as your profile picture?</p>
                  <button type="button" className="btn-use-generated" onClick={handleUseGeneratedAsProfile} disabled={saveLoading}>
                    {saveLoading ? 'Saving…' : 'Use as profile picture'}
                  </button>
                </div>
              )}
            </div>
            <div className="profile-summary-section">
              <h3 className="profile-summary-title">My reading summary</h3>
              {summaryLoading ? (
                <p className="loading">Loading summary…</p>
              ) : readingSummary ? (
                <p className="profile-reading-summary">{readingSummary}</p>
              ) : (
                <p className="profile-summary-empty">No reading summary yet.</p>
              )}
              <button
                type="button"
                className="btn-generate-summary"
                onClick={handleGenerateReadingSummary}
                disabled={summaryGenerateLoading}
              >
                {summaryGenerateLoading ? 'Generating…' : 'Generate my reading summary'}
              </button>
              {summaryError && <p className="error">{summaryError}</p>}
            </div>
          </>
        ) : (
          <form onSubmit={handleSave} className="profile-form">
            <label>
              Name
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <label>
              Profile picture URL
              <input type="url" value={profilePictureUrl} onChange={(e) => setProfilePictureUrl(e.target.value)} placeholder="https://..." />
            </label>
            {saveError && <p className="error">{saveError}</p>}
            <div className="form-actions">
              <button type="submit" disabled={saveLoading}>{saveLoading ? 'Saving…' : 'Save'}</button>
              <button type="button" onClick={() => { setEditMode(false); setSaveError(''); }}>Cancel</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
