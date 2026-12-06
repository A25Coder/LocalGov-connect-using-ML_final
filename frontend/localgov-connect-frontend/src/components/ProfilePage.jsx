import React, { useState, useEffect, useRef } from 'react';
import { authAPI, issueAPI } from '../apiClient';
import { useNavigate } from 'react-router-dom';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

// Modal component
const Modal = ({ children, onClose }) => (
  <div
    className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center"
    onClick={onClose}
  >
    <div
      className="bg-white p-6 rounded-2xl shadow-xl w-full max-w-md"
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  </div>
);

const ProfilePage = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  // State to control modals
  const [modalView, setModalView] = useState(null);

  // Profile details state
  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(null);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Statistics State
  const [stats, setStats] = useState({ total: 0 });

  // 🎖️ Achievement milestones
  const achievements = [
    { milestone: 1, icon: '🎯', name: 'First Responder' },
    { milestone: 5, icon: '🏅', name: 'Community Hero' },
    { milestone: 10, icon: '🛡️', name: 'Top Reporter' },
    { milestone: 20, icon: '🌟', name: 'Legend of Service' },
  ];

  // Use a ref to track achievements shown in the current session
  const achievementsShown = useRef(new Set());

  useEffect(() => {
    // 💡 FIX: Load the history of shown achievements from localStorage on mount
    const storedAchievements = localStorage.getItem('achievementsShown');
    if (storedAchievements) {
      achievementsShown.current = new Set(JSON.parse(storedAchievements));
    }

    const fetchAllData = async () => {
      setLoading(true);
      const { user } = await authAPI.me();

      if (user) {
        setUser(user);
        setFullName(user.full_name || '');
        setAvatarUrl(user.avatar_url);
        fetchStats();
      } else {
        navigate('/login');
      }
      setLoading(false);
    };
    fetchAllData();
  }, [navigate]);

  const fetchStats = async () => {
    try {
      const { pagination } = await issueAPI.list({ limit: 1 });
      const total = pagination.total;
      setStats({ total });

      let newAchievementEarned = false;
      achievements.forEach((ach) => {
        if (total >= ach.milestone && !achievementsShown.current.has(ach.milestone)) {
          achievementsShown.current.add(ach.milestone);
          toast.success(`🎉 Achievement Unlocked: ${ach.name}!`);
          newAchievementEarned = true;
        }
      });

      if (newAchievementEarned) {
        localStorage.setItem(
          'achievementsShown',
          JSON.stringify(Array.from(achievementsShown.current))
        );
      }
    } catch (error) {
      console.error('Error loading profile stats:', error.message);
    }
  };

  const handleLogout = async () => {
    authAPI.logout();
    navigate('/login');
  };

  const uploadAvatar = async (event) => {
    if (!event.target.files || event.target.files.length === 0) return;
    try {
      const { user: updatedUser } = await authAPI.uploadAvatar(event.target.files[0]);
      setUser(updatedUser);
      setAvatarUrl(updatedUser.avatar_url);
      toast.success('Profile picture updated!');
    } catch (error) {
      toast.error('Error uploading avatar: ' + error.message);
    }
  };

  const handleUpdateProfile = async () => {
    try {
      const { user: updatedUser } = await authAPI.updateProfile({ full_name: fullName });
      setUser(updatedUser);
      toast.success('Profile updated successfully!');
      setModalView(null);
    } catch (error) {
      toast.error('Error updating profile: ' + error.message);
    }
  };

  const handleUpdatePassword = async () => {
    if (currentPassword.length === 0) {
      toast.error('Enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }

    try {
      await authAPI.changePassword(currentPassword, newPassword);
      toast.success('Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setModalView(null);
    } catch (error) {
      toast.error('Error updating password: ' + error.message);
    }
  };

  if (loading) {
    return <div className="text-center py-10">Loading profile...</div>;
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <ToastContainer position="top-right" autoClose={3000} />

      <div className="bg-white shadow rounded-2xl p-6 text-center">
        <img
          src={avatarUrl || 'https://via.placeholder.com/100'}
          alt="Profile Avatar"
          className="w-24 h-24 rounded-full mx-auto mb-4"
        />
        <h2 className="text-xl font-bold">{fullName || 'No Name'}</h2>
        <p className="text-gray-500 mb-4">{user?.email}</p>

        <button
          className="bg-blue-500 text-white px-4 py-2 rounded-lg mr-2"
          onClick={() => setModalView('editProfile')}
        >
          Edit Profile
        </button>
        <button
          className="bg-green-500 text-white px-4 py-2 rounded-lg mr-2"
          onClick={() => setModalView('changePassword')}
        >
          Change Password
        </button>
        <button
          className="bg-red-500 text-white px-4 py-2 rounded-lg"
          onClick={handleLogout}
        >
          Logout
        </button>
      </div>

      {/* Stats */}
      <div className="bg-gray-50 shadow rounded-2xl p-6 mt-6">
        <h3 className="text-lg font-bold mb-4">📊 Your Stats</h3>
        <p>Total Issues Posted: <span className="font-bold">{stats.total}</span></p>
      </div>

      {/* Achievements */}
      <div className="bg-yellow-50 shadow rounded-2xl p-6 mt-6">
        <h3 className="text-lg font-bold mb-4">🏆 Achievements</h3>
        <div className="grid grid-cols-2 gap-4">
          {achievements
            .filter((ach) => stats.total >= ach.milestone) // only show earned
            .map((ach) => (
              <div
                key={ach.milestone}
                className="p-4 rounded-xl shadow text-center bg-green-100"
              >
                <div className="text-3xl">{ach.icon}</div>
                <p className="font-bold">{ach.name}</p>
                <small>{ach.milestone} Issues</small>
              </div>
            ))}
        </div>
      </div>

      {/* Modals */}
      {modalView === 'editProfile' && (
        <Modal onClose={() => setModalView(null)}>
          <h2 className="text-lg font-bold mb-4">Edit Profile</h2>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full border px-3 py-2 rounded-lg mb-4"
            placeholder="Full Name"
          />
          <input
            type="file"
            accept="image/*"
            onChange={uploadAvatar}
            className="mb-4"
          />
          <button
            className="bg-blue-500 text-white px-4 py-2 rounded-lg"
            onClick={handleUpdateProfile}
          >
            Save Changes
          </button>
        </Modal>
      )}

      {modalView === 'changePassword' && (
        <Modal onClose={() => setModalView(null)}>
          <h2 className="text-lg font-bold mb-4">Change Password</h2>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full border px-3 py-2 rounded-lg mb-4"
            placeholder="Current Password"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full border px-3 py-2 rounded-lg mb-4"
            placeholder="New Password"
          />
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full border px-3 py-2 rounded-lg mb-4"
            placeholder="Confirm Password"
          />
          <button
            className="bg-green-500 text-white px-4 py-2 rounded-lg"
            onClick={handleUpdatePassword}
          >
            Update Password
          </button>
        </Modal>
      )}
    </div>
  );
};

export default ProfilePage;
