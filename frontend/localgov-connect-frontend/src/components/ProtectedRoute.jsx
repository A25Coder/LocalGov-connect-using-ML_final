import React, { useEffect, useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';

function ProtectedRoute() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check for active session
    const fetchSession = async () => {
      const token = localStorage.getItem('token');
      setSession(token ? { token } : null);
      setLoading(false);
    };

    fetchSession();
  }, []);

  if (loading) {
    // Optional: Show a loading spinner while checking session
    return <div>Loading...</div>;
  }

  if (!session) {
    // If no session, redirect to login page
    return <Navigate to="/login" />;
  }

  // If session exists, show the nested content (e.g., MainLayout)
  return <Outlet />;
}

export default ProtectedRoute;