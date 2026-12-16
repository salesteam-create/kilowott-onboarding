import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './styles.css';
import Login from './admin/Login.jsx';
import AdminLayout from './admin/AdminLayout.jsx';
import Dashboard from './admin/Dashboard.jsx';
import NewOnboarding from './admin/NewOnboarding.jsx';
import Detail from './admin/Detail.jsx';
import Settings from './admin/Settings.jsx';
import Portal from './client/Portal.jsx';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<Navigate to="/admin" replace />} />
      <Route path="/admin/login" element={<Login />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="new" element={<NewOnboarding />} />
        <Route path="o/:id" element={<Detail />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="/o/:token" element={<Portal />} />
      <Route path="*" element={<div className="empty"><h2>Page not found</h2></div>} />
    </Routes>
  </BrowserRouter>
);
