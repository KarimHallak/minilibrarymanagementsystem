import React, { useState } from 'react';
import { Outlet, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ai } from '../api';

export default function Layout() {
  const { user, loading, logout } = useAuth();
  const { theme, setTheme, customTheme, setCustomThemeAndApply } = useTheme();
  const [themeLoading, setThemeLoading] = useState(false);
  const [themeError, setThemeError] = useState(null);

  const handleGenerateAiTheme = async () => {
    if (!user) return;
    setThemeError(null);
    setThemeLoading(true);
    try {
      const data = await ai.generateTheme();
      if (data.theme) {
        setCustomThemeAndApply(data.theme);
      }
    } catch (err) {
      setThemeError(err.message || 'Failed to generate theme');
    } finally {
      setThemeLoading(false);
    }
  };

  return (
    <div className="layout-root">
      <header className="layout-header">
        <div className="layout-header-left">
          <Link to="/" className="layout-logo">Library</Link>
          <nav className="layout-nav">
            <Link to="/">Home</Link>
            <Link to="/recommended">Recommended</Link>
            {user && <Link to="/my-books">My books</Link>}
            {user && <Link to="/profile">Profile</Link>}
          </nav>
          <div className="theme-toggle">
            <button
              type="button"
              className={theme === 'dark' ? 'active' : ''}
              onClick={() => setTheme('dark')}
              title="Dark theme"
            >
              Dark
            </button>
            <button
              type="button"
              className={theme === 'light' ? 'active' : ''}
              onClick={() => setTheme('light')}
              title="Light theme"
            >
              Light
            </button>
            <button
              type="button"
              className={theme === 'custom' ? 'active' : ''}
              onClick={() => setTheme('custom')}
              title="AI theme from your books"
            >
              Custom (AI)
            </button>
            {theme === 'custom' && user && (
              <button
                type="button"
                className="theme-regenerate"
                onClick={handleGenerateAiTheme}
                disabled={themeLoading}
                title="Generate theme from your borrowed books' colors"
              >
                {themeLoading ? 'Generating…' : customTheme ? 'Regenerate' : 'Generate'}
              </button>
            )}
          </div>
          {theme === 'custom' && !user && (
            <span className="theme-login-hint" title="Log in to generate AI theme">Log in to generate</span>
          )}
          {themeError && <span className="theme-error">{themeError}</span>}
        </div>
        <div className="layout-header-right">
          {!loading && (
            user ? (
              <>
                <Link to="/profile" className="header-user">
                  {user.profilePictureUrl ? (
                    <img src={user.profilePictureUrl} alt="" className="header-avatar" />
                  ) : (
                    <span className="header-avatar-placeholder">{user.name?.charAt(0)?.toUpperCase() || '?'}</span>
                  )}
                </Link>
                <span className="header-user-name" title={user.email}>{user.name}</span>
                {user.isAdmin && <span className="admin-badge">Admin</span>}
                <button type="button" onClick={logout} className="btn-logout">Log out</button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-nav">Log in</Link>
                <Link to="/signup" className="btn-nav btn-nav-primary">Sign up</Link>
              </>
            )
          )}
        </div>
      </header>
      <main className="layout-main">
        <Outlet />
      </main>
    </div>
  );
}
